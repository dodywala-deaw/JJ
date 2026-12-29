import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { SEED_SCOOTERS, SEED_STAYS, SEED_TOURS } from '../data/seedData';
import type { Booking } from '../types/hostel';

export interface WipeBookingsResult {
  deletedCount: number;
  resetItemsCount: number;
  keptRows: Booking[];
}

export async function wipeAllBookingsAndResetStock(): Promise<WipeBookingsResult> {
  // 1. Delete every booking document in chunks (<= 400 per batch)
  const bookingsSnap = await getDocs(collection(db, 'bookings'));
  const bookingIds = bookingsSnap.docs.map((d) => d.id);

  for (let i = 0; i < bookingIds.length; i += 400) {
    const batch = writeBatch(db);
    bookingIds.slice(i, i + 400).forEach((id) => {
      batch.delete(doc(db, 'bookings', id));
    });
    await batch.commit();
  }

  // 2. Restore every stay, tour, and scooter back to full availability
  const [staysSnap, toursSnap, scootersSnap] = await Promise.all([
    getDocs(collection(db, 'stays')),
    getDocs(collection(db, 'tours')),
    getDocs(collection(db, 'scooters')),
  ]);

  const stockBatch = writeBatch(db);
  let resetItemsCount = 0;

  const stayIds = new Set(staysSnap.docs.map((d) => d.id));
  staysSnap.docs.forEach((d) => {
    const seed = SEED_STAYS.find((s) => s.id === d.id);
    if (seed) {
      stockBatch.set(doc(db, 'stays', d.id), {
        ...seed,
        availableUnits: seed.totalUnits,
        updatedAt: serverTimestamp(),
      });
      resetItemsCount += 1;
    } else {
      const data = d.data();
      const total = Number(data.totalUnits);
      if (Number.isFinite(total) && total >= 1) {
        stockBatch.update(doc(db, 'stays', d.id), {
          availableUnits: Math.floor(total),
          updatedAt: serverTimestamp(),
        });
        resetItemsCount += 1;
      }
    }
  });
  SEED_STAYS.forEach((seed) => {
    if (!stayIds.has(seed.id)) {
      stockBatch.set(doc(db, 'stays', seed.id), {
        ...seed,
        availableUnits: seed.totalUnits,
        updatedAt: serverTimestamp(),
      });
      resetItemsCount += 1;
    }
  });

  const tourIds = new Set(toursSnap.docs.map((d) => d.id));
  toursSnap.docs.forEach((d) => {
    const seed = SEED_TOURS.find((tr) => tr.id === d.id);
    if (seed) {
      stockBatch.set(doc(db, 'tours', d.id), {
        ...seed,
        spotsLeft: seed.maxSpots,
        updatedAt: serverTimestamp(),
      });
      resetItemsCount += 1;
    } else {
      const data = d.data();
      const maxSpots = Number(data.maxSpots);
      if (Number.isFinite(maxSpots) && maxSpots >= 1) {
        stockBatch.update(doc(db, 'tours', d.id), {
          spotsLeft: Math.floor(maxSpots),
          updatedAt: serverTimestamp(),
        });
        resetItemsCount += 1;
      }
    }
  });
  SEED_TOURS.forEach((seed) => {
    if (!tourIds.has(seed.id)) {
      stockBatch.set(doc(db, 'tours', seed.id), {
        ...seed,
        spotsLeft: seed.maxSpots,
        updatedAt: serverTimestamp(),
      });
      resetItemsCount += 1;
    }
  });

  const scooterIds = new Set(scootersSnap.docs.map((d) => d.id));
  scootersSnap.docs.forEach((d) => {
    const seed = SEED_SCOOTERS.find((sc) => sc.id === d.id);
    if (seed) {
      stockBatch.set(doc(db, 'scooters', d.id), {
        ...seed,
        availableUnits: seed.totalUnits,
        updatedAt: serverTimestamp(),
      });
      resetItemsCount += 1;
    } else {
      const data = d.data();
      const total = Number(data.totalUnits);
      if (Number.isFinite(total) && total >= 1) {
        stockBatch.update(doc(db, 'scooters', d.id), {
          availableUnits: Math.floor(total),
          updatedAt: serverTimestamp(),
        });
        resetItemsCount += 1;
      }
    }
  });
  SEED_SCOOTERS.forEach((seed) => {
    if (!scooterIds.has(seed.id)) {
      stockBatch.set(doc(db, 'scooters', seed.id), {
        ...seed,
        availableUnits: seed.totalUnits,
        updatedAt: serverTimestamp(),
      });
      resetItemsCount += 1;
    }
  });

  if (resetItemsCount > 0) {
    await stockBatch.commit();
  }

  return {
    deletedCount: bookingIds.length,
    resetItemsCount,
    keptRows: [],
  };
}
