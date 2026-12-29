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

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

const STAY_REQUIRED_KEYS = [
  'id',
  'title',
  'subtitle',
  'description',
  'roomType',
  'pricePerNight',
  'capacity',
  'availableUnits',
  'totalUnits',
  'imageKey',
  'highlights',
  'updatedAt',
];
const STAY_ALLOWED_KEYS = new Set([...STAY_REQUIRED_KEYS, 'lastBookingId']);

const TOUR_REQUIRED_KEYS = [
  'id',
  'title',
  'summary',
  'difficulty',
  'durationCategory',
  'durationHours',
  'departureTime',
  'priceUsd',
  'spotsLeft',
  'maxSpots',
  'meetingPoint',
  'ageGuide',
  'imageKey',
  'updatedAt',
];
const TOUR_ALLOWED_KEYS = new Set([...TOUR_REQUIRED_KEYS, 'lastBookingId']);

const SCOOTER_REQUIRED_KEYS = [
  'id',
  'model',
  'engineCc',
  'transmission',
  'dailyRateUsd',
  'availableUnits',
  'totalUnits',
  'includes',
  'idealFor',
  'updatedAt',
];
const SCOOTER_ALLOWED_KEYS = new Set([...SCOOTER_REQUIRED_KEYS, 'lastBookingId']);

function isStr(v: unknown, min: number, max: number): v is string {
  return typeof v === 'string' && v.length >= min && v.length <= max;
}

function isNum(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
}

function hasExactKeySet(
  data: Record<string, unknown>,
  required: string[],
  allowed: Set<string>
): boolean {
  const keys = Object.keys(data);
  return required.every((k) => k in data) && keys.every((k) => allowed.has(k));
}

function isValidOptionalRef(data: Record<string, unknown>): boolean {
  return !('lastBookingId' in data) || (typeof data.lastBookingId === 'string' && VALID_ID_RE.test(data.lastBookingId));
}

function isValidStayDoc(data: Record<string, unknown>): boolean {
  return (
    hasExactKeySet(data, STAY_REQUIRED_KEYS, STAY_ALLOWED_KEYS) &&
    typeof data.id === 'string' &&
    VALID_ID_RE.test(data.id) &&
    isStr(data.title, 2, 120) &&
    isStr(data.subtitle, 2, 200) &&
    isStr(data.description, 4, 600) &&
    (data.roomType === 'dorm' || data.roomType === 'private' || data.roomType === 'family') &&
    isNum(data.pricePerNight, 1, 2000) &&
    isNum(data.capacity, 1, 12) &&
    isNum(data.totalUnits, 1, 100) &&
    isNum(data.availableUnits, 0, data.totalUnits) &&
    isStr(data.imageKey, 1, 64) &&
    isStr(data.highlights, 2, 240) &&
    isValidOptionalRef(data) &&
    Boolean(data.updatedAt)
  );
}

function isValidTourDoc(data: Record<string, unknown>): boolean {
  return (
    hasExactKeySet(data, TOUR_REQUIRED_KEYS, TOUR_ALLOWED_KEYS) &&
    typeof data.id === 'string' &&
    VALID_ID_RE.test(data.id) &&
    isStr(data.title, 2, 120) &&
    isStr(data.summary, 4, 500) &&
    (data.difficulty === 'easy' || data.difficulty === 'moderate' || data.difficulty === 'challenging') &&
    (data.durationCategory === 'half-day' ||
      data.durationCategory === 'full-day' ||
      data.durationCategory === 'sunrise') &&
    isNum(data.durationHours, 1, 24) &&
    isStr(data.departureTime, 2, 40) &&
    isNum(data.priceUsd, 1, 1000) &&
    isNum(data.maxSpots, 1, 60) &&
    isNum(data.spotsLeft, 0, data.maxSpots) &&
    isStr(data.meetingPoint, 2, 140) &&
    isStr(data.ageGuide, 2, 80) &&
    isStr(data.imageKey, 1, 64) &&
    isValidOptionalRef(data) &&
    Boolean(data.updatedAt)
  );
}

function isValidScooterDoc(data: Record<string, unknown>): boolean {
  return (
    hasExactKeySet(data, SCOOTER_REQUIRED_KEYS, SCOOTER_ALLOWED_KEYS) &&
    typeof data.id === 'string' &&
    VALID_ID_RE.test(data.id) &&
    isStr(data.model, 2, 100) &&
    isNum(data.engineCc, 50, 500) &&
    isStr(data.transmission, 2, 40) &&
    isNum(data.dailyRateUsd, 1, 200) &&
    isNum(data.totalUnits, 1, 100) &&
    isNum(data.availableUnits, 0, data.totalUnits) &&
    isStr(data.includes, 2, 200) &&
    isStr(data.idealFor, 2, 140) &&
    isValidOptionalRef(data) &&
    Boolean(data.updatedAt)
  );
}

function isValidCatalogDoc(itemType: BookingItemType, data: Record<string, unknown>): boolean {
  if (itemType === 'stay') return isValidStayDoc(data);
  if (itemType === 'tour') return isValidTourDoc(data);
  return isValidScooterDoc(data);
}

function clampPreservedStock(
  existingData: Record<string, unknown> | undefined,
  field: 'availableUnits' | 'spotsLeft',
  fallback: number,
  maxAllowed: number
): number {
  if (!existingData) return fallback;
  const raw = existingData[field];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(0, Math.min(maxAllowed, Math.floor(raw)));
}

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
      overwrite ? Promise.resolve(null) : getDocs(query(collection(db, 'stays'), limit(20))),
      overwrite ? Promise.resolve(null) : getDocs(query(collection(db, 'tours'), limit(30))),
      overwrite ? Promise.resolve(null) : getDocs(query(collection(db, 'scooters'), limit(20))),
      overwrite ? Promise.resolve(null) : getDocs(query(collection(db, 'activities'), limit(1))),
      overwrite ? Promise.resolve(null) : getDocs(query(collection(db, 'reviews'), limit(1))),
      overwrite ? Promise.resolve(null) : getDoc(doc(db, 'settings', 'main')),
    ]);

  const stayMap = new Map(staysSnap?.docs.map((d) => [d.id, d.data() as Record<string, unknown>]) || []);
  SEED_STAYS.forEach((s) => {
    const existing = stayMap.get(s.id);
    if (overwrite || !existing || !isValidStayDoc(existing)) {
      const availableUnits = overwrite
        ? s.availableUnits
        : clampPreservedStock(existing, 'availableUnits', s.availableUnits, s.totalUnits);
      batch.set(doc(db, 'stays', s.id), { ...s, availableUnits, updatedAt: serverTimestamp() });
      writeCount += 1;
    }
  });

  const tourMap = new Map(toursSnap?.docs.map((d) => [d.id, d.data() as Record<string, unknown>]) || []);
  SEED_TOURS.forEach((tr) => {
    const existing = tourMap.get(tr.id);
    if (overwrite || !existing || !isValidTourDoc(existing)) {
      const spotsLeft = overwrite
        ? tr.spotsLeft
        : clampPreservedStock(existing, 'spotsLeft', tr.spotsLeft, tr.maxSpots);
      batch.set(doc(db, 'tours', tr.id), { ...tr, spotsLeft, updatedAt: serverTimestamp() });
      writeCount += 1;
    }
  });

  const scooterMap = new Map(
    scootersSnap?.docs.map((d) => [d.id, d.data() as Record<string, unknown>]) || []
  );
  SEED_SCOOTERS.forEach((sc) => {
    const existing = scooterMap.get(sc.id);
    if (overwrite || !existing || !isValidScooterDoc(existing)) {
      const availableUnits = overwrite
        ? sc.availableUnits
        : clampPreservedStock(existing, 'availableUnits', sc.availableUnits, sc.totalUnits);
      batch.set(doc(db, 'scooters', sc.id), { ...sc, availableUnits, updatedAt: serverTimestamp() });
      writeCount += 1;
    }
  });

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
    if (
      secSlotSnap.exists() &&
      (secEmail === 'deawdigital@gmail.com' || secEmail === 'host.editor@joyfuljourneys.id')
    ) {
      batch.delete(doc(db, 'adminSlots', 'secondary'));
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
  const existingData = existing.exists() ? (existing.data() as Record<string, unknown>) : undefined;
  if (existingData && isValidCatalogDoc(itemType, existingData)) {
    return true;
  }

  if (itemType === 'stay') {
    const seedItem = SEED_STAYS.find((s) => s.id === itemId);
    if (!seedItem) return false;
    const availableUnits = clampPreservedStock(
      existingData,
      'availableUnits',
      seedItem.availableUnits,
      seedItem.totalUnits
    );
    await setDoc(itemRef, { ...seedItem, availableUnits, updatedAt: serverTimestamp() });
    return true;
  }

  if (itemType === 'tour') {
    const seedItem = SEED_TOURS.find((tr) => tr.id === itemId);
    if (!seedItem) return false;
    const spotsLeft = clampPreservedStock(
      existingData,
      'spotsLeft',
      seedItem.spotsLeft,
      seedItem.maxSpots
    );
    await setDoc(itemRef, { ...seedItem, spotsLeft, updatedAt: serverTimestamp() });
    return true;
  }

  const seedItem = SEED_SCOOTERS.find((sc) => sc.id === itemId);
  if (!seedItem) return false;
  const availableUnits = clampPreservedStock(
    existingData,
    'availableUnits',
    seedItem.availableUnits,
    seedItem.totalUnits
  );
  await setDoc(itemRef, { ...seedItem, availableUnits, updatedAt: serverTimestamp() });
  return true;
}
