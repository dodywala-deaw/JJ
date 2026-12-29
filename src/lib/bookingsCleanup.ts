import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import type { Booking, BookingItemType } from '../types/hostel';

export interface ClearBookingsResult {
  deletedCount: number;
  keptCount: number;
  restoredItemsCount: number;
  keptRows: Booking[];
}

export async function clearOldestBookingsAndRestoreStock(
  fraction = 0.8
): Promise<ClearBookingsResult> {
  const snap = await getDocs(collection(db, 'bookings'));
  const sortedOldestFirst = snap.docs
    .map((d) => ({
      id: d.id,
      data: d.data() as Omit<Booking, 'id'>,
    }))
    .sort((a, b) => (a.data.createdAt?.seconds || 0) - (b.data.createdAt?.seconds || 0));

  if (sortedOldestFirst.length === 0) {
    return { deletedCount: 0, keptCount: 0, restoredItemsCount: 0, keptRows: [] };
  }

  const deleteCount =
    sortedOldestFirst.length === 1
      ? 1
      : Math.min(sortedOldestFirst.length - 1, Math.round(sortedOldestFirst.length * fraction));
  const toDelete = sortedOldestFirst.slice(0, deleteCount);

  // Sum freed units/spots per catalog item from the bookings being removed
  const freedByKey = new Map<string, { itemType: BookingItemType; itemId: string; qty: number }>();
  toDelete.forEach((row) => {
    const qty = Number(row.data.quantity);
    if (!Number.isFinite(qty) || qty <= 0) return;
    if (
      row.data.itemType !== 'stay' &&
      row.data.itemType !== 'tour' &&
      row.data.itemType !== 'scooter'
    ) {
      return;
    }
    if (!row.data.itemId) return;
    const key = `${row.data.itemType}:${row.data.itemId}`;
    const existing = freedByKey.get(key);
    if (existing) {
      existing.qty += Math.floor(qty);
    } else {
      freedByKey.set(key, {
        itemType: row.data.itemType,
        itemId: row.data.itemId,
        qty: Math.floor(qty),
      });
    }
  });

  // Prepare clamped stock updates for existing catalog documents
  const stockUpdates: {
    colName: 'stays' | 'tours' | 'scooters';
    itemId: string;
    field: 'availableUnits' | 'spotsLeft';
    nextVal: number;
  }[] = [];

  for (const entry of freedByKey.values()) {
    const colName =
      entry.itemType === 'stay' ? 'stays' : entry.itemType === 'tour' ? 'tours' : 'scooters';
    const field = entry.itemType === 'tour' ? 'spotsLeft' : 'availableUnits';
    const maxField = entry.itemType === 'tour' ? 'maxSpots' : 'totalUnits';
    const itemSnap = await getDoc(doc(db, colName, entry.itemId));
    if (!itemSnap.exists()) continue;
    const itemData = itemSnap.data();
    const currentAvail = Number(itemData[field] ?? 0);
    const maxVal = Number(itemData[maxField] ?? currentAvail);
    if (!Number.isFinite(currentAvail) || !Number.isFinite(maxVal) || maxVal < 1) continue;
    const nextVal = Math.max(0, Math.min(maxVal, Math.floor(currentAvail + entry.qty)));
    if (nextVal !== currentAvail) {
      stockUpdates.push({ colName, itemId: entry.itemId, field, nextVal });
    }
  }

  // Delete bookings in chunks (<= 400 per batch)
  for (let i = 0; i < toDelete.length; i += 400) {
    const batch = writeBatch(db);
    toDelete.slice(i, i + 400).forEach((row) => {
      batch.delete(doc(db, 'bookings', row.id));
    });
    await batch.commit();
  }

  // Apply stock restoration in one batch
  if (stockUpdates.length > 0) {
    const stockBatch = writeBatch(db);
    stockUpdates.forEach((u) => {
      stockBatch.update(doc(db, u.colName, u.itemId), {
        [u.field]: u.nextVal,
        updatedAt: serverTimestamp(),
      });
    });
    await stockBatch.commit();
  }

  const keptRows = sortedOldestFirst
    .slice(deleteCount)
    .reverse()
    .slice(0, 50)
    .map((row) => ({ id: row.id, ...row.data }));

  return {
    deletedCount: toDelete.length,
    keptCount: sortedOldestFirst.length - deleteCount,
    restoredItemsCount: stockUpdates.length,
    keptRows,
  };
}
