import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from './firebase';
import {
  SEED_ACTIVITIES,
  SEED_ADMIN_SLOTS,
  SEED_REVIEWS,
  SEED_SCOOTERS,
  SEED_SETTINGS,
  SEED_STAYS,
  SEED_TOURS,
} from '../data/seedData';
import type { BookingItemType } from '../types/hostel';

export async function ensureCatalogSeeded(
  user: User,
  isPrimary: boolean,
  options?: { overwriteCatalog?: boolean }
): Promise<boolean> {
  const overwrite = options?.overwriteCatalog === true;
  const batch = writeBatch(db);
  let writeCount = 0;

  const [staysSnap, toursSnap, scootersSnap, activitiesSnap, reviewsSnap, settingsSnap] =
    await Promise.all([
      overwrite ? Promise.resolve(null) : getDocs(query(collection(db, 'stays'), limit(1))),
      overwrite ? Promise.resolve(null) : getDocs(query(collection(db, 'tours'), limit(1))),
      overwrite ? Promise.resolve(null) : getDocs(query(collection(db, 'scooters'), limit(1))),
      overwrite ? Promise.resolve(null) : getDocs(query(collection(db, 'activities'), limit(1))),
      overwrite ? Promise.resolve(null) : getDocs(query(collection(db, 'reviews'), limit(1))),
      overwrite ? Promise.resolve(null) : getDoc(doc(db, 'settings', 'main')),
    ]);

  if (overwrite || staysSnap?.empty) {
    SEED_STAYS.forEach((s) => {
      batch.set(doc(db, 'stays', s.id), { ...s, updatedAt: serverTimestamp() });
      writeCount += 1;
    });
  }

  if (overwrite || toursSnap?.empty) {
    SEED_TOURS.forEach((tr) => {
      batch.set(doc(db, 'tours', tr.id), { ...tr, updatedAt: serverTimestamp() });
      writeCount += 1;
    });
  }

  if (overwrite || scootersSnap?.empty) {
    SEED_SCOOTERS.forEach((sc) => {
      batch.set(doc(db, 'scooters', sc.id), { ...sc, updatedAt: serverTimestamp() });
      writeCount += 1;
    });
  }

  if (overwrite || activitiesSnap?.empty) {
    SEED_ACTIVITIES.forEach((a) => {
      batch.set(doc(db, 'activities', a.id), { ...a, updatedAt: serverTimestamp() });
      writeCount += 1;
    });
  }

  if (overwrite || reviewsSnap?.empty) {
    SEED_REVIEWS.forEach((r) => {
      batch.set(doc(db, 'reviews', r.id), {
        userId: user.uid,
        authorName: r.authorName,
        origin: r.origin,
        travelerType: r.travelerType,
        rating: r.rating,
        comment: r.comment,
        createdAt: serverTimestamp(),
      });
      writeCount += 1;
    });
  }

  if (overwrite || !settingsSnap?.exists()) {
    batch.set(doc(db, 'settings', 'main'), { ...SEED_SETTINGS, updatedAt: serverTimestamp() });
    writeCount += 1;
  }

  if (isPrimary) {
    const [primSlotSnap, secSlotSnap] = await Promise.all([
      getDoc(doc(db, 'adminSlots', 'primary')),
      getDoc(doc(db, 'adminSlots', 'secondary')),
    ]);
    if (!primSlotSnap.exists()) {
      const primary = SEED_ADMIN_SLOTS[0];
      batch.set(doc(db, 'adminSlots', 'primary'), { ...primary, updatedAt: serverTimestamp() });
      writeCount += 1;
    }
    const secEmail = secSlotSnap.exists()
      ? String(secSlotSnap.data()?.email || '').toLowerCase()
      : '';
    if (!secSlotSnap.exists() || secEmail === 'host.editor@joyfuljourneys.id') {
      const secondary = SEED_ADMIN_SLOTS[1];
      batch.set(doc(db, 'adminSlots', 'secondary'), { ...secondary, updatedAt: serverTimestamp() });
      writeCount += 1;
    }
  }

  if (writeCount === 0) return false;
  await batch.commit();
  return true;
}

export async function ensureBookingItemExists(
  itemType: BookingItemType,
  itemId: string
): Promise<boolean> {
  const colName = itemType === 'stay' ? 'stays' : itemType === 'tour' ? 'tours' : 'scooters';
  const itemRef = doc(db, colName, itemId);
  const existing = await getDoc(itemRef);
  if (existing.exists()) return true;

  const seedItem =
    itemType === 'stay'
      ? SEED_STAYS.find((s) => s.id === itemId)
      : itemType === 'tour'
      ? SEED_TOURS.find((tr) => tr.id === itemId)
      : SEED_SCOOTERS.find((sc) => sc.id === itemId);

  if (!seedItem) return false;
  await setDoc(itemRef, { ...seedItem, updatedAt: serverTimestamp() });
  return true;
}
