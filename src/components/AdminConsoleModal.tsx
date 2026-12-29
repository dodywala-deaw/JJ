import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  PRIMARY_ADMIN_EMAIL,
  SEED_ACTIVITIES,
  SEED_ADMIN_SLOTS,
  SEED_REVIEWS,
  SEED_SCOOTERS,
  SEED_SETTINGS,
  SEED_STAYS,
  SEED_TOURS,
} from '../data/seedData';
import type {
  ActivityGuide,
  AdminSlot,
  Booking,
  BookingStatus,
  Scooter,
  SiteSettings,
  Stay,
  SupportMessage,
  SupportThread,
  Tour,
} from '../types/hostel';

type AdminTab = 'bookings' | 'inventory' | 'guide' | 'chat' | 'editors';

interface AdminConsoleModalProps {
  open: boolean;
  user: User | null;
  stays: Stay[];
  tours: Tour[];
  scooters: Scooter[];
  activities: ActivityGuide[];
  settings: SiteSettings;
  adminSlots: AdminSlot[];
  onClose: () => void;
  onRefresh: () => void;
}

export function AdminConsoleModal({
  open,
  user,
  stays,
  tours,
  scooters,
  activities,
  settings,
  adminSlots,
  onClose,
  onRefresh,
}: AdminConsoleModalProps) {
  const [tab, setTab] = useState<AdminTab>('bookings');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Secondary admin slot state
  const currentSecondary = adminSlots.find((s) => s.slot === 'secondary');
  const [secEmail, setSecEmail] = useState(currentSecondary?.email || '');
  const [secName, setSecName] = useState(currentSecondary?.displayName || '');

  // Editable settings state
  const [welcomeNote, setWelcomeNote] = useState(settings.welcomeNote);
  const [deskHours, setDeskHours] = useState(settings.deskHours);
  const [phoneDisplay, setPhoneDisplay] = useState(settings.phoneDisplay);
  const [shuttleNote, setShuttleNote] = useState(settings.shuttleNote);

  // New activity state
  const [newActTitle, setNewActTitle] = useState('');
  const [newActCat, setNewActCat] = useState<ActivityGuide['category']>('culture');
  const [newActTime, setNewActTime] = useState('Morning');
  const [newActDist, setNewActDist] = useState('10 min walk');
  const [newActTip, setNewActTip] = useState('');

  const isPrimary = (user?.email || '').toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    if (!open || !user) return;
    setWelcomeNote(settings.welcomeNote);
    setDeskHours(settings.deskHours);
    setPhoneDisplay(settings.phoneDisplay);
    setShuttleNote(settings.shuttleNote);
    setSecEmail(currentSecondary?.email || '');
    setSecName(currentSecondary?.displayName || '');
  }, [open, user, settings, currentSecondary]);

  useEffect(() => {
    if (!open || !user) return;
    const loadAdminData = async () => {
      try {
        const bSnap = await getDocs(query(collection(db, 'bookings'), limit(50)));
        const bRows = bSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Booking, 'id'>),
        }));
        bRows.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setBookings(bRows);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'bookings');
      }

      try {
        const tSnap = await getDocs(query(collection(db, 'supportThreads'), limit(30)));
        const tRows = tSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SupportThread, 'id'>),
        }));
        setThreads(tRows);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'supportThreads');
      }
    };
    void loadAdminData();
  }, [open, user, tab]);

  useEffect(() => {
    if (!open || !activeThreadId) return;
    const loadMsgs = async () => {
      try {
        const path = `supportThreads/${activeThreadId}/messages`;
        const mSnap = await getDocs(
          query(collection(db, path), orderBy('createdAt', 'asc'), limit(40))
        );
        setMessages(
          mSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportMessage, 'id'>),
          }))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `supportThreads/${activeThreadId}/messages`);
      }
    };
    void loadMsgs();
  }, [open, activeThreadId]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleSeedDatabase = async () => {
    setBusy(true);
    try {
      const batch = writeBatch(db);
      SEED_STAYS.forEach((s) =>
        batch.set(doc(db, 'stays', s.id), { ...s, updatedAt: serverTimestamp() })
      );
      SEED_TOURS.forEach((tr) =>
        batch.set(doc(db, 'tours', tr.id), { ...tr, updatedAt: serverTimestamp() })
      );
      SEED_SCOOTERS.forEach((sc) =>
        batch.set(doc(db, 'scooters', sc.id), { ...sc, updatedAt: serverTimestamp() })
      );
      SEED_ACTIVITIES.forEach((a) =>
        batch.set(doc(db, 'activities', a.id), { ...a, updatedAt: serverTimestamp() })
      );
      SEED_REVIEWS.forEach((r) =>
        batch.set(doc(db, 'reviews', r.id), {
          userId: r.userId,
          authorName: r.authorName,
          origin: r.origin,
          travelerType: r.travelerType,
          rating: r.rating,
          comment: r.comment,
          createdAt: serverTimestamp(),
        })
      );
      batch.set(doc(db, 'settings', 'main'), { ...SEED_SETTINGS, updatedAt: serverTimestamp() });
      if (isPrimary) {
        SEED_ADMIN_SLOTS.forEach((slot) =>
          batch.set(doc(db, 'adminSlots', slot.slot), { ...slot, updatedAt: serverTimestamp() })
        );
      }
      await batch.commit();
      flash('Catalog synced to Firestore.');
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch-seed');
    } finally {
      setBusy(false);
    }
  };

  const handleBookingStatus = async (bookingId: string, status: BookingStatus) => {
    try {
      await updateDoc(doc(db, 'bookings', bookingId), {
        status,
        updatedAt: serverTimestamp(),
      });
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, status } : b)));
      flash(`Booking marked ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
    }
  };

  const handleAdjustStock = async (
    colName: 'stays' | 'tours' | 'scooters',
    id: string,
    field: 'availableUnits' | 'spotsLeft',
    nextVal: number,
    maxVal: number
  ) => {
    const clamped = Math.max(0, Math.min(maxVal, nextVal));
    try {
      await setDoc(
        doc(db, colName, id),
        { [field]: clamped, updatedAt: serverTimestamp() },
        { merge: true }
      );
      flash('Live availability updated.');
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${colName}/${id}`);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'settings', 'main'), {
        welcomeNote: welcomeNote.trim().slice(0, 240),
        deskHours: deskHours.trim().slice(0, 80),
        phoneDisplay: phoneDisplay.trim().slice(0, 40),
        shuttleNote: shuttleNote.trim().slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      flash('Site settings saved.');
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    }
  };

  const handleAddActivity = async (e: FormEvent) => {
    e.preventDefault();
    if (!newActTitle.trim() || !newActTip.trim()) return;
    const id = `act-${Date.now()}`;
    try {
      await setDoc(doc(db, 'activities', id), {
        id,
        title: newActTitle.trim().slice(0, 120),
        category: newActCat,
        bestTime: newActTime.trim().slice(0, 60),
        distanceText: newActDist.trim().slice(0, 60),
        tip: newActTip.trim().slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      setNewActTitle('');
      setNewActTip('');
      flash('Activity added to local guide.');
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `activities/${id}`);
    }
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !activeThreadId || !replyText.trim()) return;
    const clean = replyText.trim().slice(0, 800);
    try {
      await addDoc(collection(db, 'supportThreads', activeThreadId, 'messages'), {
        senderId: user.uid,
        senderName: (user.displayName || 'JoyfulJourneys Desk').slice(0, 100),
        senderRole: 'admin',
        text: clean,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'supportThreads', activeThreadId), {
        lastMessage: clean.slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `local-${Date.now()}`,
          senderId: user.uid,
          senderName: user.displayName || 'JoyfulJourneys Desk',
          senderRole: 'admin',
          text: clean,
        },
      ]);
      setReplyText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `supportThreads/${activeThreadId}/messages`);
    }
  };

  const handleSaveSecondaryAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPrimary) return;
    const cleanEmail = secEmail.trim().toLowerCase().slice(0, 160);
    const cleanName = secName.trim().slice(0, 100);
    if (!cleanEmail.includes('@') || cleanName.length < 2) return;
    try {
      await setDoc(doc(db, 'adminSlots', 'secondary'), {
        slot: 'secondary',
        email: cleanEmail,
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
      flash('Second editor account updated.');
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'adminSlots/secondary');
    }
  };

  if (!open) return null;

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'bookings', label: 'Bookings' },
    { id: 'inventory', label: 'Live Stock' },
    { id: 'guide', label: 'Local Guide' },
    { id: 'chat', label: 'Live Chat' },
    { id: 'editors', label: '2 Editors' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B2616]/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-[#DCE4DE] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 bg-[#14532D] text-white flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold">JoyfulJourneys Admin Desk</h2>
            <p className="text-xs text-[#DCE8DF]">{user?.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSeedDatabase()}
              className="px-3 py-1.5 rounded-lg bg-[#D97706] text-white text-xs font-medium hover:bg-[#B45309] disabled:opacity-50 whitespace-nowrap"
            >
              {busy ? 'Syncing...' : 'Sync catalog to DB'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin"
              className="p-2 rounded-lg hover:bg-white/15"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="px-6 pt-3 border-b border-[#DCE4DE] flex items-center gap-1 overflow-x-auto bg-[#F5F7F4]">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2.5 text-sm font-medium rounded-t-lg transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-[#14532D] border border-b-0 border-[#DCE4DE]'
                  : 'text-[#4A5E52] hover:text-[#14532D]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {notice && (
          <div className="px-6 py-2 bg-[#E5EFE8] text-[#14532D] text-xs font-medium">{notice}</div>
        )}

        <div className="p-6 overflow-y-auto flex-1">
          {tab === 'bookings' && (
            <div>
              {bookings.length === 0 ? (
                <p className="text-sm text-[#4A5E52] py-8 text-center">No bookings found yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#DCE4DE] text-[#4A5E52]">
                        <th className="py-2 pr-3 font-medium">Guest</th>
                        <th className="py-2 pr-3 font-medium">Item</th>
                        <th className="py-2 pr-3 font-medium">Date</th>
                        <th className="py-2 pr-3 font-medium">Total</th>
                        <th className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE4DE]">
                      {bookings.map((b) => (
                        <tr key={b.id}>
                          <td className="py-3 pr-3">
                            <div className="font-semibold text-[#14231B]">{b.guestName}</div>
                            <div className="text-[#4A5E52]">{b.guestEmail}</div>
                          </td>
                          <td className="py-3 pr-3">
                            <div className="text-[#14231B]">{b.itemTitle}</div>
                            <div className="text-[#4A5E52] capitalize tabular-nums">
                              {b.itemType} · {b.quantity}x
                            </div>
                          </td>
                          <td className="py-3 pr-3 tabular-nums text-[#364A3E]">{b.startDate}</td>
                          <td className="py-3 pr-3 tabular-nums font-semibold text-[#14532D]">
                            ${b.totalUsd}
                          </td>
                          <td className="py-3">
                            <select
                              value={b.status}
                              onChange={(e) =>
                                void handleBookingStatus(b.id, e.target.value as BookingStatus)
                              }
                              className="px-2 py-1 rounded border border-[#DCE4DE] bg-white text-xs"
                            >
                              <option value="pending">Pending</option>
                              <option value="confirmed">Confirmed</option>
                              <option value="completed">Completed</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'inventory' && (
            <div className="space-y-8">
              <div>
                <h3 className="font-display text-lg font-semibold mb-3">Stays</h3>
                <div className="divide-y divide-[#DCE4DE]">
                  {stays.map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#14231B]">{s.title}</p>
                        <p className="text-xs text-[#4A5E52] tabular-nums">
                          ${s.pricePerNight}/night · {s.availableUnits} / {s.totalUnits} open
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleAdjustStock(
                              'stays',
                              s.id,
                              'availableUnits',
                              s.availableUnits - 1,
                              s.totalUnits
                            )
                          }
                          className="w-8 h-8 rounded border border-[#DCE4DE] text-sm font-semibold"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-sm font-semibold tabular-nums">
                          {s.availableUnits}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleAdjustStock(
                              'stays',
                              s.id,
                              'availableUnits',
                              s.availableUnits + 1,
                              s.totalUnits
                            )
                          }
                          className="w-8 h-8 rounded border border-[#DCE4DE] text-sm font-semibold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-display text-lg font-semibold mb-3">Guided Tours</h3>
                <div className="divide-y divide-[#DCE4DE]">
                  {tours.map((tr) => (
                    <div key={tr.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#14231B]">{tr.title}</p>
                        <p className="text-xs text-[#4A5E52] tabular-nums">
                          ${tr.priceUsd} · {tr.spotsLeft} / {tr.maxSpots} spots
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleAdjustStock(
                              'tours',
                              tr.id,
                              'spotsLeft',
                              tr.spotsLeft - 1,
                              tr.maxSpots
                            )
                          }
                          className="w-8 h-8 rounded border border-[#DCE4DE] text-sm font-semibold"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-sm font-semibold tabular-nums">
                          {tr.spotsLeft}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleAdjustStock(
                              'tours',
                              tr.id,
                              'spotsLeft',
                              tr.spotsLeft + 1,
                              tr.maxSpots
                            )
                          }
                          className="w-8 h-8 rounded border border-[#DCE4DE] text-sm font-semibold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-display text-lg font-semibold mb-3">Scooters</h3>
                <div className="divide-y divide-[#DCE4DE]">
                  {scooters.map((sc) => (
                    <div key={sc.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#14231B]">{sc.model}</p>
                        <p className="text-xs text-[#4A5E52] tabular-nums">
                          ${sc.dailyRateUsd}/day · {sc.availableUnits} / {sc.totalUnits} ready
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleAdjustStock(
                              'scooters',
                              sc.id,
                              'availableUnits',
                              sc.availableUnits - 1,
                              sc.totalUnits
                            )
                          }
                          className="w-8 h-8 rounded border border-[#DCE4DE] text-sm font-semibold"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-sm font-semibold tabular-nums">
                          {sc.availableUnits}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleAdjustStock(
                              'scooters',
                              sc.id,
                              'availableUnits',
                              sc.availableUnits + 1,
                              sc.totalUnits
                            )
                          }
                          className="w-8 h-8 rounded border border-[#DCE4DE] text-sm font-semibold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'guide' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <form onSubmit={handleSaveSettings} className="space-y-3">
                <h3 className="font-display text-lg font-semibold">Front Desk Info</h3>
                <div>
                  <label className="block text-xs text-[#4A5E52] mb-1">Welcome note</label>
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={welcomeNote}
                    onChange={(e) => setWelcomeNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#4A5E52] mb-1">Desk hours</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={deskHours}
                    onChange={(e) => setDeskHours(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#4A5E52] mb-1">Phone display</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={phoneDisplay}
                    onChange={(e) => setPhoneDisplay(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#4A5E52] mb-1">Shuttle note</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={shuttleNote}
                    onChange={(e) => setShuttleNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-xs font-medium"
                >
                  Save desk info
                </button>
              </form>

              <form onSubmit={handleAddActivity} className="space-y-3">
                <h3 className="font-display text-lg font-semibold">
                  Add Local Guide Pick ({activities.length})
                </h3>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={newActTitle}
                  onChange={(e) => setNewActTitle(e.target.value)}
                  placeholder="Title (e.g., Sayan Sunset Overlook)"
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newActCat}
                    onChange={(e) => setNewActCat(e.target.value as ActivityGuide['category'])}
                    className="px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs bg-white"
                  >
                    <option value="culture">Culture</option>
                    <option value="nature">Nature</option>
                    <option value="wellness">Wellness</option>
                    <option value="food">Food</option>
                  </select>
                  <input
                    type="text"
                    maxLength={60}
                    value={newActDist}
                    onChange={(e) => setNewActDist(e.target.value)}
                    placeholder="Distance"
                    className="px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs"
                  />
                </div>
                <input
                  type="text"
                  maxLength={60}
                  value={newActTime}
                  onChange={(e) => setNewActTime(e.target.value)}
                  placeholder="Best time"
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs"
                />
                <textarea
                  rows={2}
                  required
                  maxLength={400}
                  value={newActTip}
                  onChange={(e) => setNewActTip(e.target.value)}
                  placeholder="Local tip for guests..."
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#D97706] text-white text-xs font-medium"
                >
                  Add guide item
                </button>
              </form>
            </div>
          )}

          {tab === 'chat' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[300px]">
              <div className="md:col-span-5 border-r border-[#DCE4DE] pr-4 space-y-2">
                {threads.length === 0 ? (
                  <p className="text-xs text-[#4A5E52] py-4">No live support conversations yet.</p>
                ) : (
                  threads.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setActiveThreadId(th.id)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                        activeThreadId === th.id
                          ? 'bg-[#E5EFE8] border-[#14532D]'
                          : 'bg-white border-[#DCE4DE]'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#14231B]">{th.guestName}</div>
                      <div className="text-[11px] text-[#4A5E52] truncate mt-0.5">
                        {th.lastMessage}
                      </div>
                    </button>
                  ))
                )}
              </div>
              <div className="md:col-span-7 flex flex-col">
                {!activeThreadId ? (
                  <p className="text-xs text-[#4A5E52] py-4">Select a guest thread to reply.</p>
                ) : (
                  <>
                    <div className="flex-1 space-y-2 max-h-[240px] overflow-y-auto mb-3">
                      {messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-2.5 rounded-lg text-xs ${
                            m.senderRole === 'admin'
                              ? 'bg-[#14532D] text-white ml-8'
                              : 'bg-[#F5F7F4] text-[#14231B] mr-8'
                          }`}
                        >
                          <div className="font-semibold text-[10px] opacity-80 mb-0.5">
                            {m.senderName}
                          </div>
                          {m.text}
                        </div>
                      ))}
                    </div>
                    <form onSubmit={handleSendReply} className="flex gap-2">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write reply..."
                        className="flex-1 px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-xs font-medium"
                      >
                        Send
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          )}

          {tab === 'editors' && (
            <div className="max-w-lg space-y-6">
              <div>
                <h3 className="font-display text-lg font-semibold mb-1">
                  Two Assigned Hostel Editors
                </h3>
                <p className="text-xs text-[#4A5E52] leading-relaxed">
                  Only these two verified Google accounts can edit content, update live tour or
                  scooter availability, reply to support threads, and manage bookings.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#F5F7F4] border border-[#DCE4DE]">
                <div className="text-xs font-medium text-[#4A5E52]">Editor 1 (Primary)</div>
                <div className="text-sm font-semibold text-[#14231B] mt-1">
                  {PRIMARY_ADMIN_EMAIL}
                </div>
              </div>

              <form
                onSubmit={handleSaveSecondaryAdmin}
                className="p-4 rounded-xl bg-white border border-[#DCE4DE] space-y-3"
              >
                <div className="text-xs font-medium text-[#4A5E52]">Editor 2 (Secondary)</div>
                <input
                  type="text"
                  disabled={!isPrimary}
                  value={secName}
                  onChange={(e) => setSecName(e.target.value)}
                  placeholder="Host name"
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] text-sm disabled:bg-[#F5F7F4]"
                />
                <input
                  type="email"
                  disabled={!isPrimary}
                  value={secEmail}
                  onChange={(e) => setSecEmail(e.target.value)}
                  placeholder="host@example.com"
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] text-sm disabled:bg-[#F5F7F4]"
                />
                {isPrimary ? (
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-xs font-medium"
                  >
                    Assign second editor
                  </button>
                ) : (
                  <p className="text-[11px] text-[#4A5E52]">
                    Only the primary editor can reassign the second editor email.
                  </p>
                )}
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
