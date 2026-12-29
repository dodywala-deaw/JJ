import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ensureCatalogSeeded } from '../lib/seedCatalog';
import { getBookingConfirmationCode } from '../lib/bookingConfirmation';
import { PRIMARY_ADMIN_EMAIL } from '../data/seedData';
import type {
  ActivityGuide,
  AdminSlot,
  Booking,
  BookingStatus,
  DemoAccessPass,
  Scooter,
  SiteSettings,
  Stay,
  SupportMessage,
  SupportThread,
  Tour,
} from '../types/hostel';

type AdminTab = 'bookings' | 'demo' | 'inventory' | 'guide' | 'chat' | 'editors';

const DEFAULT_DEMO_MAX_BOOKINGS = 5;
const EMAIL_KEY_RE = /^[^/\s@]+@[^/\s@]+\.[^/\s@]+$/;

function getExpiryMs(pass: DemoAccessPass): number {
  if (!pass.expiresAt) return 0;
  if (typeof pass.expiresAt.toMillis === 'function') return pass.expiresAt.toMillis();
  return (pass.expiresAt.seconds || 0) * 1000;
}

function formatRemaining(msLeft: number): string {
  if (msLeft <= 0) return 'Expired';
  const totalMins = Math.ceil(msLeft / 60000);
  if (totalMins < 60) return `${totalMins}m left`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs}h ${mins}m left` : `${hrs}h left`;
}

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
  const [confirmClearBookings, setConfirmClearBookings] = useState(false);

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

  // Demo access pass state
  const [demoPasses, setDemoPasses] = useState<DemoAccessPass[]>([]);
  const [demoEmail, setDemoEmail] = useState('');
  const [demoNote, setDemoNote] = useState('');
  const [demoHours, setDemoHours] = useState(1);
  const [demoMaxBookings, setDemoMaxBookings] = useState(DEFAULT_DEMO_MAX_BOOKINGS);
  const [nowMs, setNowMs] = useState(() => Date.now());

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

      try {
        const dSnap = await getDocs(query(collection(db, 'demoAccess'), limit(50)));
        const dRows = dSnap.docs.map((d) => d.data() as DemoAccessPass);
        dRows.sort((a, b) => getExpiryMs(b) - getExpiryMs(a));
        setDemoPasses(dRows);
      } catch {
        setDemoPasses([]);
      }
    };
    void loadAdminData();
  }, [open, user, tab]);

  useEffect(() => {
    if (!open || tab !== 'demo') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [open, tab]);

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

  const refreshDemoPasses = async () => {
    const dSnap = await getDocs(query(collection(db, 'demoAccess'), limit(50)));
    const dRows = dSnap.docs.map((d) => d.data() as DemoAccessPass);
    dRows.sort((a, b) => getExpiryMs(b) - getExpiryMs(a));
    setDemoPasses(dRows);
    setNowMs(Date.now());
  };

  const handleGrantDemoAccess = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const emailKey = demoEmail.trim().toLowerCase();
    if (!EMAIL_KEY_RE.test(emailKey) || emailKey.length < 5 || emailKey.length > 160) {
      flash('Please enter a valid client email address.');
      return;
    }
    const maxCap = Math.max(1, Math.min(50, Math.floor(Number(demoMaxBookings) || DEFAULT_DEMO_MAX_BOOKINGS)));
    const hours = Math.max(1, Math.min(168, Number(demoHours) || 1));
    setBusy(true);
    try {
      await setDoc(doc(db, 'demoAccess', emailKey), {
        email: emailKey,
        note: demoNote.trim().slice(0, 120),
        grantedBy: (user.email || PRIMARY_ADMIN_EMAIL).trim().toLowerCase(),
        expiresAt: Timestamp.fromMillis(Date.now() + hours * 3600_000),
        maxBookings: maxCap,
        bookingsUsed: 0,
        revoked: false,
        updatedAt: serverTimestamp(),
      });
      setDemoEmail('');
      setDemoNote('');
      setDemoHours(1);
      setDemoMaxBookings(DEFAULT_DEMO_MAX_BOOKINGS);
      await refreshDemoPasses();
      flash(`Granted ${hours}h demo access (${maxCap} bookings) to ${emailKey}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to grant access.';
      flash(`Failed: ${msg}`);
    } finally {
      setBusy(false);
    }
  };

  const handleExtendDemoPass = async (pass: DemoAccessPass) => {
    try {
      const baseMs = Math.max(Date.now(), getExpiryMs(pass));
      await updateDoc(doc(db, 'demoAccess', pass.email), {
        expiresAt: Timestamp.fromMillis(baseMs + 3600_000),
        revoked: false,
        updatedAt: serverTimestamp(),
      });
      await refreshDemoPasses();
      flash(`Extended ${pass.email} by 1 hour.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `demoAccess/${pass.email}`);
    }
  };

  const handleResetDemoUsage = async (pass: DemoAccessPass) => {
    try {
      await updateDoc(doc(db, 'demoAccess', pass.email), {
        bookingsUsed: 0,
        revoked: false,
        updatedAt: serverTimestamp(),
      });
      await refreshDemoPasses();
      flash(`Reset booking counter for ${pass.email} (0 / ${pass.maxBookings}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `demoAccess/${pass.email}`);
    }
  };

  const handleRevokeDemoPass = async (pass: DemoAccessPass) => {
    try {
      await updateDoc(doc(db, 'demoAccess', pass.email), {
        revoked: true,
        updatedAt: serverTimestamp(),
      });
      await refreshDemoPasses();
      flash(`Revoked demo access for ${pass.email}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `demoAccess/${pass.email}`);
    }
  };

  const handleDeleteDemoPass = async (pass: DemoAccessPass) => {
    try {
      await deleteDoc(doc(db, 'demoAccess', pass.email));
      await refreshDemoPasses();
      flash(`Removed ${pass.email} from Demo Access.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `demoAccess/${pass.email}`);
    }
  };

  const handleSeedDatabase = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await ensureCatalogSeeded(user, isPrimary, { overwriteCatalog: true });
      flash('Catalog synced to Firestore.');
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sync catalog right now.';
      flash(`Sync failed: ${msg}`);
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

  const handleClearOldestBookings = async () => {
    setBusy(true);
    try {
      const snap = await getDocs(collection(db, 'bookings'));
      const sortedOldestFirst = snap.docs
        .map((d) => ({
          id: d.id,
          data: d.data() as Omit<Booking, 'id'>,
        }))
        .sort((a, b) => (a.data.createdAt?.seconds || 0) - (b.data.createdAt?.seconds || 0));

      if (sortedOldestFirst.length === 0) {
        flash('No bookings to clear.');
        setConfirmClearBookings(false);
        return;
      }

      const deleteCount =
        sortedOldestFirst.length === 1
          ? 1
          : Math.min(sortedOldestFirst.length - 1, Math.round(sortedOldestFirst.length * 0.8));
      const toDelete = sortedOldestFirst.slice(0, deleteCount);

      for (let i = 0; i < toDelete.length; i += 400) {
        const batch = writeBatch(db);
        toDelete.slice(i, i + 400).forEach((row) => {
          batch.delete(doc(db, 'bookings', row.id));
        });
        await batch.commit();
      }

      const keptRows = sortedOldestFirst
        .slice(deleteCount)
        .reverse()
        .slice(0, 50)
        .map((row) => ({ id: row.id, ...row.data }));
      setBookings(keptRows);
      setConfirmClearBookings(false);
      flash(
        `Cleared ${toDelete.length} oldest booking(s). Kept ${sortedOldestFirst.length - deleteCount} newest.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to clear bookings.';
      flash(`Clear failed: ${msg}`);
    } finally {
      setBusy(false);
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
    { id: 'demo', label: 'Demo Access' },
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
            <div className="space-y-4">
              {bookings.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DCE4DE]">
                  <p className="text-xs text-[#4A5E52] tabular-nums">
                    Showing <span className="font-semibold text-[#14231B]">{bookings.length}</span>{' '}
                    booking(s)
                  </p>
                  {confirmClearBookings ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-red-700 tabular-nums">
                        Delete oldest 80% ({bookings.length === 1 ? 1 : Math.min(bookings.length - 1, Math.round(bookings.length * 0.8))})?
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleClearOldestBookings()}
                        className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-medium hover:bg-red-800 disabled:opacity-50"
                      >
                        {busy ? 'Clearing...' : 'Confirm delete'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmClearBookings(false)}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE4DE] bg-white text-xs font-medium text-[#364A3E]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearBookings(true)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-medium hover:bg-red-100"
                    >
                      Clear oldest 80%
                    </button>
                  )}
                </div>
              )}

              {bookings.length === 0 ? (
                <p className="text-sm text-[#4A5E52] py-8 text-center">No bookings found yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#DCE4DE] text-[#4A5E52]">
                        <th className="py-2 pr-3 font-medium">Ref #</th>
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
                          <td className="py-3 pr-3 font-mono font-semibold text-[#14532D] whitespace-nowrap">
                            {getBookingConfirmationCode(b)}
                          </td>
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

          {tab === 'demo' && (
            <div className="space-y-6">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#14231B]">
                  Client Demo Booking Access
                </h3>
                <p className="text-xs text-[#4A5E52] leading-relaxed mt-1">
                  Unlock booking for prospective clients who contact you via deawdigital.com.
                  Access expires automatically by Firestore server time and caps bookings per pass.
                </p>
              </div>

              <form
                onSubmit={handleGrantDemoAccess}
                className="p-4 rounded-xl bg-[#F5F7F4] border border-[#DCE4DE] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#364A3E] mb-1">
                      Client Google Email
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={160}
                      value={demoEmail}
                      onChange={(e) => setDemoEmail(e.target.value)}
                      placeholder="client@gmail.com"
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#364A3E] mb-1">
                      Client Name / Note (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={demoNote}
                      onChange={(e) => setDemoNote(e.target.value)}
                      placeholder="Villa prospect"
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] bg-white text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-medium text-[#364A3E] mb-1">
                      Duration
                    </label>
                    <select
                      value={demoHours}
                      onChange={(e) => setDemoHours(Number(e.target.value) || 1)}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] bg-white text-sm"
                    >
                      <option value={1}>1 hour</option>
                      <option value={2}>2 hours</option>
                      <option value={24}>24 hours</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#364A3E] mb-1">
                      Max Bookings
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={demoMaxBookings}
                      onChange={(e) =>
                        setDemoMaxBookings(
                          Math.max(1, Math.min(50, Number(e.target.value) || DEFAULT_DEMO_MAX_BOOKINGS))
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE4DE] bg-white text-sm tabular-nums"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full px-4 py-2 rounded-lg bg-[#14532D] text-white text-xs font-medium hover:bg-[#166534] disabled:opacity-50 min-h-[38px]"
                    >
                      Grant {demoHours === 1 ? '1-Hour' : `${demoHours}h`} Access
                    </button>
                  </div>
                </div>
              </form>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[#4A5E52] mb-2">
                  Issued Passes ({demoPasses.length})
                </h4>
                {demoPasses.length === 0 ? (
                  <p className="text-sm text-[#4A5E52] py-6 text-center border border-dashed border-[#DCE4DE] rounded-xl">
                    No client demo passes issued yet. Grant one above to unlock booking.
                  </p>
                ) : (
                  <div className="divide-y divide-[#DCE4DE] border border-[#DCE4DE] rounded-xl bg-white">
                    {demoPasses.map((pass) => {
                      const msLeft = getExpiryMs(pass) - nowMs;
                      const limitReached = pass.bookingsUsed >= pass.maxBookings;
                      const isActive = !pass.revoked && msLeft > 0 && !limitReached;
                      const statusLabel = pass.revoked
                        ? 'Revoked'
                        : msLeft <= 0
                        ? 'Expired'
                        : limitReached
                        ? 'Limit reached'
                        : 'Active';
                      const statusColor = isActive
                        ? 'text-[#15803D]'
                        : pass.revoked
                        ? 'text-red-700'
                        : 'text-[#B45309]';

                      return (
                        <div
                          key={pass.email}
                          className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[#14231B] break-all">
                                {pass.email}
                              </span>
                              <span className={`text-xs font-semibold ${statusColor}`}>
                                {statusLabel}
                              </span>
                            </div>
                            <p className="text-xs text-[#4A5E52] mt-0.5 tabular-nums">
                              {pass.note ? `${pass.note} · ` : ''}
                              {pass.bookingsUsed} / {pass.maxBookings} bookings ·{' '}
                              {pass.revoked ? 'Access disabled' : formatRemaining(msLeft)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleExtendDemoPass(pass)}
                              className="px-2.5 py-1.5 rounded-md border border-[#DCE4DE] text-xs font-medium text-[#14532D] hover:bg-[#E5EFE8]"
                            >
                              +1 Hour
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleResetDemoUsage(pass)}
                              className="px-2.5 py-1.5 rounded-md border border-[#DCE4DE] text-xs font-medium text-[#364A3E] hover:bg-[#F5F7F4]"
                            >
                              Reset 0/{pass.maxBookings}
                            </button>
                            {!pass.revoked && (
                              <button
                                type="button"
                                onClick={() => void handleRevokeDemoPass(pass)}
                                className="px-2.5 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100"
                              >
                                Revoke
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteDemoPass(pass)}
                              className="px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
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
