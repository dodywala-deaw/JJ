import { useEffect, useState, type FormEvent } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { BookingItemType, Scooter, Stay, Tour } from '../types/hostel';
import type { TranslationDict } from '../data/translations';

interface BookingModalProps {
  open: boolean;
  t: TranslationDict;
  user: User | null;
  stays: Stay[];
  tours: Tour[];
  scooters: Scooter[];
  initialType: BookingItemType;
  initialItemId?: string;
  onClose: () => void;
  onSignIn: () => void;
  onBooked: () => void;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function BookingModal({
  open,
  t,
  user,
  stays,
  tours,
  scooters,
  initialType,
  initialItemId,
  onClose,
  onSignIn,
  onBooked,
}: BookingModalProps) {
  const [itemType, setItemType] = useState<BookingItemType>(initialType);
  const [selectedId, setSelectedId] = useState<string>(initialItemId || '');
  const [startDate, setStartDate] = useState<string>(getTodayIso());
  const [daysOrNights, setDaysOrNights] = useState<number>(2);
  const [quantity, setQuantity] = useState<number>(1);
  const [guestName, setGuestName] = useState<string>(user?.displayName || '');
  const [guestEmail, setGuestEmail] = useState<string>(user?.email || '');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!open) return;
    setItemType(initialType);
    setSuccess(false);
    setError(null);
    setGuestName(user?.displayName || '');
    setGuestEmail(user?.email || '');
    setDaysOrNights(initialType === 'tour' ? 1 : 2);
    setQuantity(1);
    if (initialItemId) {
      setSelectedId(initialItemId);
    } else if (initialType === 'stay' && stays[0]) {
      setSelectedId(stays[0].id);
    } else if (initialType === 'tour' && tours[0]) {
      setSelectedId(tours[0].id);
    } else if (initialType === 'scooter' && scooters[0]) {
      setSelectedId(scooters[0].id);
    }
  }, [open, initialType, initialItemId, user, stays, tours, scooters]);

  if (!open) return null;

  const list =
    itemType === 'stay'
      ? stays.map((s) => ({
          id: s.id,
          label: s.title,
          unitPrice: s.pricePerNight,
          available: s.availableUnits,
        }))
      : itemType === 'tour'
      ? tours.map((tr) => ({
          id: tr.id,
          label: tr.title,
          unitPrice: tr.priceUsd,
          available: tr.spotsLeft,
        }))
      : scooters.map((sc) => ({
          id: sc.id,
          label: sc.model,
          unitPrice: sc.dailyRateUsd,
          available: sc.availableUnits,
        }));

  const currentItem = list.find((i) => i.id === selectedId) || list[0];
  const effectiveDuration = itemType === 'tour' ? 1 : Math.max(1, Math.min(30, daysOrNights));
  const maxQty = currentItem ? Math.min(10, Math.max(0, currentItem.available)) : 0;
  const totalUsd = currentItem ? currentItem.unitPrice * effectiveDuration * quantity : 0;

  const handleTypeSwitch = (nextType: BookingItemType) => {
    setItemType(nextType);
    setError(null);
    setDaysOrNights(nextType === 'tour' ? 1 : 2);
    setQuantity(1);
    if (nextType === 'stay' && stays[0]) setSelectedId(stays[0].id);
    if (nextType === 'tour' && tours[0]) setSelectedId(tours[0].id);
    if (nextType === 'scooter' && scooters[0]) setSelectedId(scooters[0].id);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !currentItem) return;
    if (currentItem.available < quantity) {
      setError(t.booking.noAvailability);
      return;
    }
    const cleanName = guestName.trim().slice(0, 120);
    const cleanEmail = guestEmail.trim().slice(0, 160);
    const cleanNotes = notes.trim().slice(0, 500);
    if (cleanName.length < 2 || !cleanEmail.includes('@')) {
      setError('Please enter a valid name and email address.');
      return;
    }

    setSubmitting(true);
    setError(null);

    const bookingId = `bk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const colName = itemType === 'stay' ? 'stays' : itemType === 'tour' ? 'tours' : 'scooters';
    const itemRef = doc(db, colName, currentItem.id);
    const bookingRef = doc(db, 'bookings', bookingId);

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(itemRef);
        if (!snap.exists()) {
          throw new Error('Selected option is no longer available.');
        }
        const data = snap.data();
        const availField = itemType === 'tour' ? 'spotsLeft' : 'availableUnits';
        const currentAvail = Number(data[availField] ?? 0);
        if (currentAvail < quantity) {
          throw new Error(t.booking.noAvailability);
        }

        tx.set(bookingRef, {
          userId: user.uid,
          guestName: cleanName,
          guestEmail: cleanEmail,
          itemType,
          itemId: currentItem.id,
          itemTitle: currentItem.label.slice(0, 140),
          startDate,
          daysOrNights: effectiveDuration,
          quantity,
          totalUsd,
          notes: cleanNotes,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(itemRef, {
          [availField]: currentAvail - quantity,
          lastBookingId: bookingId,
          updatedAt: serverTimestamp(),
        });
      });

      setSuccess(true);
      onBooked();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        handleFirestoreError(err, OperationType.WRITE, `bookings/${bookingId}`);
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B2616]/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full max-w-lg bg-white rounded-2xl border border-[#DCE4DE] shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#DCE4DE] flex items-center justify-between">
          <h2 id="booking-modal-title" className="font-display text-xl font-semibold text-[#14231B]">
            {t.booking.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.booking.close}
            className="p-2 rounded-lg text-[#4A5E52] hover:bg-[#F2F7F4]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto">
          {success ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="w-12 h-12 text-[#15803D] mx-auto mb-4" aria-hidden="true" />
              <h3 className="font-display text-2xl font-semibold text-[#14231B] mb-2">
                {t.booking.successTitle}
              </h3>
              <p className="text-sm text-[#4A5E52] leading-relaxed mb-6">{t.booking.successBody}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534]"
              >
                {t.booking.close}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#E5EFE8]">
                {(['stay', 'tour', 'scooter'] as BookingItemType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleTypeSwitch(type)}
                    className={`py-2 px-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                      itemType === type
                        ? 'bg-white text-[#14532D] shadow-sm'
                        : 'text-[#364A3E] hover:text-[#14532D]'
                    }`}
                  >
                    {t.booking[type]}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                  {t.booking.selectItem}
                </label>
                <select
                  value={currentItem?.id || ''}
                  onChange={(e) => {
                    setSelectedId(e.target.value);
                    setQuantity(1);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DCE4DE] bg-white text-sm text-[#14231B] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                >
                  {list.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} — ${opt.unitPrice} ({opt.available} left)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                    {t.booking.date}
                  </label>
                  <input
                    type="date"
                    min={getTodayIso()}
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#DCE4DE] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>
                {itemType !== 'tour' && (
                  <div>
                    <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                      {itemType === 'stay' ? t.booking.nights : t.booking.days}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={daysOrNights}
                      onChange={(e) => setDaysOrNights(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#DCE4DE] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                    {t.booking.quantity}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, maxQty)}
                    disabled={maxQty === 0}
                    value={quantity}
                    onChange={(e) =>
                      setQuantity(Math.max(1, Math.min(maxQty || 1, Number(e.target.value) || 1)))
                    }
                    className="w-full px-3 py-2.5 rounded-lg border border-[#DCE4DE] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                    {t.booking.guestName}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Maya Patel"
                    className="w-full px-3 py-2.5 rounded-lg border border-[#DCE4DE] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                    {t.booking.guestEmail}
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={160}
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2.5 rounded-lg border border-[#DCE4DE] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                  {t.booking.notes}
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#DCE4DE] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>

              {error && <p className="text-xs font-medium text-red-700">{error}</p>}

              <div className="pt-3 border-t border-[#DCE4DE] flex items-center justify-between gap-4">
                <div>
                  <span className="block text-xs text-[#4A5E52]">{t.booking.total}</span>
                  <span className="font-display text-2xl font-semibold text-[#14532D] tabular-nums">
                    ${totalUsd}
                  </span>
                </div>

                {user ? (
                  <button
                    type="submit"
                    disabled={submitting || maxQty === 0}
                    className="px-6 py-3 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-50 transition-colors"
                  >
                    {submitting ? '...' : t.booking.confirm}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-5 py-3 rounded-lg bg-[#D97706] text-white text-sm font-medium hover:bg-[#B45309] transition-colors"
                  >
                    {t.nav.signIn}
                  </button>
                )}
              </div>

              {!user && (
                <p className="text-xs text-[#4A5E52] leading-relaxed">{t.booking.signInPrompt}</p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
