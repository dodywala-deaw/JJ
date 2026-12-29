import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getBookingConfirmationCode } from '../lib/bookingConfirmation';
import type { Booking } from '../types/hostel';
import type { TranslationDict } from '../data/translations';

interface MyBookingsModalProps {
  open: boolean;
  t: TranslationDict;
  user: User | null;
  onClose: () => void;
}

export function MyBookingsModal({ open, t, user, onClose }: MyBookingsModalProps) {
  const [items, setItems] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);

  const uid = user?.uid;

  useEffect(() => {
    if (!open || !uid) return;
    let cancelled = false;
    setLoading(true);
    const load = async () => {
      try {
        const q = query(collection(db, 'bookings'), where('userId', '==', uid), limit(30));
        const snap = await getDocs(q);
        if (cancelled) return;
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Booking, 'id'>),
        }));
        rows.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setItems(rows);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'bookings');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [open, uid]);

  const handleCancel = async (id: string) => {
    try {
      await updateDoc(doc(db, 'bookings', id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      setItems((prev) => prev.map((b) => (b.id === id ? { ...b, status: 'cancelled' } : b)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B2616]/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl bg-white rounded-2xl border border-[#DCE4DE] shadow-xl overflow-hidden max-h-[85vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#DCE4DE] flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-[#14231B]">{t.nav.myBookings}</h2>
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
          {loading && <p className="text-sm text-[#4A5E52] py-6 text-center">Loading...</p>}
          {!loading && items.length === 0 && (
            <p className="text-sm text-[#4A5E52] py-8 text-center">
              No reservations yet. Book a room, tour, or scooter to see it here.
            </p>
          )}
          {!loading && items.length > 0 && (
            <ul className="divide-y divide-[#DCE4DE]">
              {items.map((b) => (
                <li key={b.id} className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#14231B]">{b.itemTitle}</p>
                    <p className="text-xs font-mono font-semibold text-[#14532D] mt-0.5">
                      Ref: {getBookingConfirmationCode(b)}
                    </p>
                    <p className="text-xs text-[#4A5E52] mt-0.5 tabular-nums">
                      {b.itemType} · {b.startDate} · {b.quantity}x · ${b.totalUsd}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-semibold text-[#14532D] capitalize">
                      {b.status}
                    </span>
                    {b.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => void handleCancel(b.id)}
                        className="text-xs font-medium text-red-700 hover:underline"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
