import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X, CheckCircle2, Copy, Check, Mail, Clock, Lock, ExternalLink } from 'lucide-react';
import { doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../lib/firebase';
import { ensureBookingItemExists } from '../lib/seedCatalog';
import {
  buildConfirmationMailtoHref,
  generateConfirmationCode,
  requestBookingEmails,
  type BookingEmailPayload,
} from '../lib/bookingConfirmation';
import type { AdminSlot, BookingItemType, DemoAccessPass, Scooter, Stay, Tour } from '../types/hostel';
import type { TranslationDict } from '../data/translations';

interface BookingModalProps {
  open: boolean;
  t: TranslationDict;
  user: User | null;
  isAdmin?: boolean;
  stays: Stay[];
  tours: Tour[];
  scooters: Scooter[];
  adminSlots: AdminSlot[];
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

function getPassExpiryMs(pass: DemoAccessPass): number {
  if (!pass.expiresAt) return 0;
  if (typeof pass.expiresAt.toMillis === 'function') return pass.expiresAt.toMillis();
  return (pass.expiresAt.seconds || 0) * 1000;
}

function formatPassRemaining(msLeft: number): string {
  if (msLeft <= 0) return '0m left';
  const totalMins = Math.ceil(msLeft / 60000);
  if (totalMins < 60) return `${totalMins}m left`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs}h ${mins}m left` : `${hrs}h left`;
}

export function BookingModal({
  open,
  t,
  user,
  isAdmin = false,
  stays,
  tours,
  scooters,
  adminSlots,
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
  const [guestName, setGuestName] = useState<string>('');
  const [guestEmail, setGuestEmail] = useState<string>(user?.email || '');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingEmailPayload | null>(null);
  const [emailStatus, setEmailStatus] = useState<
    'idle' | 'sending' | 'sent' | 'not_configured' | 'failed'
  >('idle');
  const [emailErrorDetail, setEmailErrorDetail] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [demoPass, setDemoPass] = useState<DemoAccessPass | null>(null);
  const [demoPassLoading, setDemoPassLoading] = useState(false);
  const [demoNowMs, setDemoNowMs] = useState(() => Date.now());
  const wasOpenRef = useRef(false);
  const dispatchIdRef = useRef(0);
  const submittingRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    dispatchIdRef.current += 1;
    setItemType(initialType);
    setSuccess(false);
    setConfirmedBooking(null);
    setEmailErrorDetail(null);
    setEmailStatus('idle');
    setCopiedCode(false);
    setError(null);
    setGuestName('');
    setGuestEmail(user?.email || '');
    setNotes('');
    setStartDate(getTodayIso());
    setDaysOrNights(initialType === 'tour' ? 1 : 2);
    setQuantity(1);
    if (initialItemId) {
      setSelectedId(initialItemId);
    } else if (initialType === 'stay' && stays.length > 0) {
      setSelectedId((stays.find((s) => Number(s.availableUnits) > 0) || stays[0]).id);
    } else if (initialType === 'tour' && tours.length > 0) {
      setSelectedId((tours.find((tr) => Number(tr.spotsLeft) > 0) || tours[0]).id);
    } else if (initialType === 'scooter' && scooters.length > 0) {
      setSelectedId((scooters.find((sc) => Number(sc.availableUnits) > 0) || scooters[0]).id);
    }
  }, [open, initialType, initialItemId, user, stays, tours, scooters]);

  // If the user signs in while the modal is already open, prefill blank email only
  useEffect(() => {
    if (!open || !user) return;
    setGuestEmail((prev) => prev || user.email || '');
  }, [open, user]);

  // Listen to the signed-in non-admin user's 1-hour demo access pass
  useEffect(() => {
    const emailKey = (user?.email || '').trim().toLowerCase();
    if (!open || !user || isAdmin || !emailKey) {
      setDemoPass(null);
      setDemoPassLoading(false);
      return;
    }

    setDemoPassLoading(true);
    setDemoNowMs(Date.now());
    const unsub = onSnapshot(
      doc(db, 'demoAccess', emailKey),
      (snap) => {
        setDemoPass(snap.exists() ? (snap.data() as DemoAccessPass) : null);
        setDemoPassLoading(false);
        setDemoNowMs(Date.now());
      },
      () => {
        setDemoPass(null);
        setDemoPassLoading(false);
      }
    );

    const ticker = window.setInterval(() => setDemoNowMs(Date.now()), 15000);
    return () => {
      unsub();
      window.clearInterval(ticker);
    };
  }, [open, user, isAdmin]);

  if (!open) return null;

  const demoMsLeft = demoPass ? getPassExpiryMs(demoPass) - demoNowMs : 0;
  const demoRemainingBookings = demoPass
    ? Math.max(0, demoPass.maxBookings - demoPass.bookingsUsed)
    : 0;
  const demoState: 'admin' | 'guest_signed_out' | 'loading' | 'active' | 'none' | 'revoked' | 'expired' | 'limit' =
    !user
      ? 'guest_signed_out'
      : isAdmin
      ? 'admin'
      : demoPassLoading
      ? 'loading'
      : !demoPass
      ? 'none'
      : demoPass.revoked
      ? 'revoked'
      : demoMsLeft <= 0
      ? 'expired'
      : demoPass.bookingsUsed >= demoPass.maxBookings
      ? 'limit'
      : 'active';
  const canSubmitDemo = demoState === 'admin' || demoState === 'active';

  const safeCount = (val: unknown): number => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  };

  const list =
    itemType === 'stay'
      ? stays.map((s) => ({
          id: s.id,
          label: s.title,
          unitPrice: s.pricePerNight,
          available: safeCount(s.availableUnits),
        }))
      : itemType === 'tour'
      ? tours.map((tr) => ({
          id: tr.id,
          label: tr.title,
          unitPrice: tr.priceUsd,
          available: safeCount(tr.spotsLeft),
        }))
      : scooters.map((sc) => ({
          id: sc.id,
          label: sc.model,
          unitPrice: sc.dailyRateUsd,
          available: safeCount(sc.availableUnits),
        }));

  const currentItem = list.find((i) => i.id === selectedId) || list[0];
  const hasOtherAvailable = list.some((i) => i.id !== currentItem?.id && i.available > 0);
  const effectiveDuration = itemType === 'tour' ? 1 : Math.max(1, Math.min(30, daysOrNights));
  const maxQty = currentItem ? Math.min(10, Math.max(0, currentItem.available)) : 0;
  const totalUsd = currentItem ? currentItem.unitPrice * effectiveDuration * quantity : 0;

  const handleTypeSwitch = (nextType: BookingItemType) => {
    setItemType(nextType);
    setError(null);
    setDaysOrNights(nextType === 'tour' ? 1 : 2);
    setQuantity(1);
    if (nextType === 'stay' && stays.length > 0) {
      setSelectedId((stays.find((s) => safeCount(s.availableUnits) > 0) || stays[0]).id);
    }
    if (nextType === 'tour' && tours.length > 0) {
      setSelectedId((tours.find((tr) => safeCount(tr.spotsLeft) > 0) || tours[0]).id);
    }
    if (nextType === 'scooter' && scooters.length > 0) {
      setSelectedId((scooters.find((sc) => safeCount(sc.availableUnits) > 0) || scooters[0]).id);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || submittingRef.current) return;
    if (!user.emailVerified) {
      setError('Please sign in with a verified Google account to complete your booking.');
      return;
    }
    if (!currentItem) {
      setError('Please choose a room, tour, or scooter to reserve.');
      return;
    }
    if (currentItem.available < quantity) {
      setError(t.booking.noAvailability);
      return;
    }
    const cleanName = guestName.trim().slice(0, 120);
    const cleanEmail = guestEmail.trim().slice(0, 160);
    const cleanNotes = notes.trim().slice(0, 500);
    const emailValid = cleanEmail.length >= 5 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
    if (cleanName.length < 2 || !emailValid) {
      setError('Please enter a valid name and email address.');
      return;
    }
    if (totalUsd < 1 || totalUsd > 20000) {
      setError('Please reduce the number of nights or units so the booking total stays under $20,000.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    const bookingId = `bk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const confirmationCode = generateConfirmationCode();
    const colName = itemType === 'stay' ? 'stays' : itemType === 'tour' ? 'tours' : 'scooters';
    const itemRef = doc(db, colName, currentItem.id);
    const bookingRef = doc(db, 'bookings', bookingId);

    const payload: BookingEmailPayload = {
      confirmationCode,
      guestName: cleanName,
      guestEmail: cleanEmail,
      itemType,
      itemTitle: currentItem.label.slice(0, 140),
      startDate,
      daysOrNights: effectiveDuration,
      quantity,
      totalUsd,
      notes: cleanNotes,
    };

    try {
      if (isAdmin) {
        try {
          await ensureBookingItemExists(itemType, currentItem.id);
        } catch {
          // Proceed to transaction so existing catalog items can still be booked
        }
      }

      const callerEmailKey = (user.email || '').trim().toLowerCase();
      const demoAccessRef = doc(db, 'demoAccess', callerEmailKey);

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(itemRef);
        const passSnap = isAdmin ? null : await tx.get(demoAccessRef);

        if (!snap.exists()) {
          throw new Error(
            'Online booking is not initialized for this item yet. Please contact the hostel team or try again shortly.'
          );
        }

        let nextDemoUsed = 0;
        if (!isAdmin) {
          if (!passSnap || !passSnap.exists()) {
            throw new Error(
              'Demo booking requires a 1-hour access pass. Please request access at deawdigital.com.'
            );
          }
          const passData = passSnap.data() as DemoAccessPass;
          const expMs = getPassExpiryMs(passData);
          if (passData.revoked) {
            throw new Error('Your demo booking access pass has been revoked.');
          }
          if (expMs <= Date.now()) {
            throw new Error('Your 1-hour demo access pass has expired. Please request a new pass at deawdigital.com.');
          }
          if (passData.bookingsUsed >= passData.maxBookings) {
            throw new Error(
              `You have used all ${passData.maxBookings} demo bookings allowed on this pass.`
            );
          }
          nextDemoUsed = passData.bookingsUsed + 1;
        }

        const data = snap.data();
        const availField = itemType === 'tour' ? 'spotsLeft' : 'availableUnits';
        const currentAvail = Number(data[availField] ?? 0);
        if (currentAvail < quantity) {
          throw new Error(t.booking.noAvailability);
        }

        tx.set(bookingRef, {
          userId: user.uid,
          guestName: payload.guestName,
          guestEmail: payload.guestEmail,
          itemType: payload.itemType,
          itemId: currentItem.id,
          itemTitle: payload.itemTitle,
          startDate: payload.startDate,
          daysOrNights: payload.daysOrNights,
          quantity: payload.quantity,
          totalUsd: payload.totalUsd,
          notes: payload.notes,
          status: 'pending',
          confirmationCode: payload.confirmationCode,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(itemRef, {
          [availField]: currentAvail - quantity,
          lastBookingId: bookingId,
          updatedAt: serverTimestamp(),
        });

        if (!isAdmin) {
          tx.update(demoAccessRef, {
            bookingsUsed: nextDemoUsed,
            lastBookingId: bookingId,
            updatedAt: serverTimestamp(),
          });
        }
      });

      const dispatchId = ++dispatchIdRef.current;
      setConfirmedBooking(payload);
      setEmailErrorDetail(null);
      setSuccess(true);
      onBooked();

      setEmailStatus('sending');
      user
        .getIdToken()
        .then((idToken) => requestBookingEmails(idToken, payload))
        .then((res) => {
          if (dispatchIdRef.current !== dispatchId) return;
          if (res.status === 'failed') {
            setEmailErrorDetail(res.detail || res.reason || 'Email delivery failed.');
          }
          setEmailStatus(res.status);
        })
        .catch(() => {
          if (dispatchIdRef.current !== dispatchId) return;
          setEmailErrorDetail('Unable to reach the email service.');
          setEmailStatus('failed');
        });
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'permission-denied' || msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        console.error('Booking permission error', code, msg);
        setError(
          `Unable to save booking (${code || 'permission-denied'}). Please sign out, sign back in with a verified Google account, and try again.`
        );
      } else if (code) {
        console.error('Booking error', code, msg);
        setError(`Could not complete booking (${code}): ${msg}`);
      } else {
        setError(msg || 'Could not complete booking. Please try again.');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const adminEmails = adminSlots.map((s) => s.email).filter((e) => e.includes('@'));
  const adminCopyLabel =
    adminEmails.length > 1
      ? 'all hostel admins'
      : adminEmails.length === 1
      ? 'the hostel admin'
      : 'the hostel team';

  const handleCopyCode = async () => {
    if (!confirmedBooking) return;
    try {
      await navigator.clipboard.writeText(confirmedBooking.confirmationCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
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
          {success && confirmedBooking ? (
            <div className="py-4 text-center space-y-5">
              <div>
                <CheckCircle2 className="w-11 h-11 text-[#15803D] mx-auto mb-3" aria-hidden="true" />
                <h3 className="font-display text-2xl font-semibold text-[#14231B]">
                  {t.booking.successTitle}
                </h3>
                <p className="text-sm text-[#4A5E52] leading-relaxed mt-1.5">
                  {t.booking.successBody}
                </p>
              </div>

              <div className="rounded-xl border border-[#C7DACB] bg-[#F2F7F4] p-4">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#364A3E]">
                  Confirmation Number
                </span>
                <div className="mt-1.5 flex items-center justify-center gap-2.5">
                  <span className="font-mono text-xl font-bold text-[#14532D] tracking-wide">
                    {confirmedBooking.confirmationCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    aria-label="Copy confirmation number"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#C7DACB] bg-white text-xs font-medium text-[#14532D] hover:bg-[#E5EFE8] transition-colors"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#DCE4DE] bg-white p-4 text-left text-xs space-y-2">
                <div className="flex justify-between gap-3">
                  <span className="text-[#4A5E52]">Reservation</span>
                  <span className="font-semibold text-[#14231B] text-right">
                    {confirmedBooking.itemTitle}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#4A5E52]">Date</span>
                  <span className="text-[#14231B] tabular-nums">{confirmedBooking.startDate}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#4A5E52]">Guests / Units</span>
                  <span className="text-[#14231B] tabular-nums">
                    {confirmedBooking.quantity}x
                    {confirmedBooking.itemType !== 'tour'
                      ? ` · ${confirmedBooking.daysOrNights} ${
                          confirmedBooking.itemType === 'stay' ? 'night(s)' : 'day(s)'
                        }`
                      : ''}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#DCE4DE] flex justify-between gap-3">
                  <span className="font-semibold text-[#14231B]">Estimated Total</span>
                  <span className="font-bold text-[#14532D] tabular-nums">
                    ${confirmedBooking.totalUsd} USD
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[#DCE4DE] bg-[#FAFCFA] p-3.5 text-xs text-[#364A3E] leading-relaxed">
                {emailStatus === 'sending' && (
                  <span>Sending confirmation email to {confirmedBooking.guestEmail}...</span>
                )}
                {emailStatus === 'sent' && (
                  <span className="text-[#14532D] font-medium">
                    Confirmation email sent to {confirmedBooking.guestEmail}.
                  </span>
                )}
                {(emailStatus === 'not_configured' || emailStatus === 'failed') && (
                  <div className="space-y-2.5">
                    {emailStatus === 'failed' ? (
                      <p className="text-red-700">
                        Email could not be sent automatically: {emailErrorDetail || 'Email provider rejected the request.'}
                      </p>
                    ) : (
                      <p>
                        Automatic email delivery is ready once <span className="font-mono">RESEND_API_KEY</span> is added in Cloudflare Worker Variables and Secrets.
                      </p>
                    )}
                    <a
                      href={buildConfirmationMailtoHref(confirmedBooking, adminEmails)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#14532D] text-[#14532D] text-xs font-medium hover:bg-[#E5EFE8] transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                      Email confirmation to guest &amp; {adminCopyLabel}
                    </a>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534]"
              >
                {t.booking.close}
              </button>
            </div>
          ) : user && !isAdmin && demoState === 'loading' ? (
            <div className="py-10 text-center text-sm text-[#4A5E52]">
              Checking demo booking access...
            </div>
          ) : user && !isAdmin && !canSubmitDemo ? (
            <div className="py-5 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-2xl font-semibold text-[#14231B]">
                  {demoState === 'expired'
                    ? 'Demo Access Expired'
                    : demoState === 'limit'
                    ? 'Demo Booking Limit Reached'
                    : demoState === 'revoked'
                    ? 'Demo Access Inactive'
                    : 'Demo Booking Is By Request'}
                </h3>
                <p className="text-sm text-[#4A5E52] leading-relaxed max-w-sm mx-auto">
                  {demoState === 'expired' ? (
                    <>
                      Your 1-hour demo access pass has ended. Reach out via{' '}
                      <a
                        href="https://deawdigital.com/#contact"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[#14532D] underline underline-offset-2 hover:text-[#166534]"
                      >
                        deawdigital.com
                      </a>{' '}
                      to unlock another session.
                    </>
                  ) : demoState === 'limit' ? (
                    `You have used all ${demoPass?.maxBookings || 5} test bookings allowed for this 1-hour demo pass.`
                  ) : demoState === 'revoked' ? (
                    <>
                      Your demo booking access is currently paused. Reach out via{' '}
                      <a
                        href="https://deawdigital.com/#contact"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[#14532D] underline underline-offset-2 hover:text-[#166534]"
                      >
                        deawdigital.com
                      </a>{' '}
                      if you need access again.
                    </>
                  ) : (
                    <>
                      You can explore every page freely. To test the live booking flow, request a 1-hour demo pass (up to 5 bookings) via{' '}
                      <a
                        href="https://deawdigital.com/#contact"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[#14532D] underline underline-offset-2 hover:text-[#166534]"
                      >
                        deawdigital.com
                      </a>
                      .
                    </>
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-[#DCE4DE] bg-[#F5F7F4] px-4 py-3 text-xs text-[#364A3E]">
                Signed in as <span className="font-semibold text-[#14231B] break-all">{user.email}</span>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                <a
                  href="https://deawdigital.com/#contact"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors"
                >
                  Request Access on deawdigital.com
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-lg border border-[#DCE4DE] bg-white text-[#14231B] text-sm font-medium hover:border-[#14532D] transition-colors"
                >
                  {t.booking.close}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {demoState === 'active' && demoPass && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#C7DACB] bg-[#F2F7F4] px-3 py-2 text-xs text-[#14532D]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    Demo access active · {formatPassRemaining(demoMsLeft)}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {demoRemainingBookings} of {demoPass.maxBookings} bookings left
                  </span>
                </div>
              )}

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
                      {opt.label} — ${opt.unitPrice}{' '}
                      {opt.available > 0 ? `(${opt.available} left)` : '(Sold out)'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className={itemType === 'tour' ? 'col-span-2 sm:col-span-1 min-w-0' : 'col-span-2 min-w-0'}>
                  <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                    {t.booking.date}
                  </label>
                  <input
                    type="date"
                    min={getTodayIso()}
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="block w-full min-w-0 max-w-full h-[42px] appearance-none px-3 py-2.5 rounded-lg border border-[#DCE4DE] bg-white text-left text-sm text-[#14231B] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#14532D] box-border"
                  />
                </div>
                {itemType !== 'tour' && (
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                      {itemType === 'stay' ? t.booking.nights : t.booking.days}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={daysOrNights}
                      onChange={(e) => setDaysOrNights(Math.max(1, Number(e.target.value) || 1))}
                      className="block w-full min-w-0 h-[42px] px-3 py-2.5 rounded-lg border border-[#DCE4DE] bg-white text-sm text-[#14231B] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#14532D] box-border"
                    />
                  </div>
                )}
                <div className={itemType === 'tour' ? 'col-span-2 sm:col-span-1 min-w-0' : 'min-w-0'}>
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
                    className="block w-full min-w-0 h-[42px] px-3 py-2.5 rounded-lg border border-[#DCE4DE] bg-white text-sm text-[#14231B] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#14532D] box-border"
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

              {!error && currentItem && maxQty === 0 && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  {t.booking.noAvailability}{' '}
                  {hasOtherAvailable
                    ? 'Please choose another option from the list above.'
                    : isAdmin
                    ? 'Increase availability in Admin → Inventory or click Sync catalog to DB.'
                    : 'Please check back soon or choose another booking type.'}
                </p>
              )}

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
                    disabled={submitting || maxQty === 0 || !canSubmitDemo}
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
