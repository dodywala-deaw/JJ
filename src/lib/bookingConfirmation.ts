import type { Booking, BookingItemType } from '../types/hostel';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CLIENT_TIMEOUT_MS = 12000;

export interface BookingEmailPayload {
  confirmationCode: string;
  guestName: string;
  guestEmail: string;
  itemType: BookingItemType;
  itemTitle: string;
  startDate: string;
  daysOrNights: number;
  quantity: number;
  totalUsd: number;
  notes: string;
}

export type EmailDispatchResult =
  | { status: 'sent'; recipients: string[] }
  | { status: 'not_configured' }
  | { status: 'failed'; reason?: string; detail?: string };

export function generateConfirmationCode(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    const idx =
      typeof crypto !== 'undefined' && crypto.getRandomValues
        ? crypto.getRandomValues(new Uint32Array(1))[0] % CODE_ALPHABET.length
        : Math.floor(Math.random() * CODE_ALPHABET.length);
    suffix += CODE_ALPHABET[idx];
  }
  return `JJ-${y}${m}${d}-${suffix}`;
}

export function getBookingConfirmationCode(
  booking: Pick<Booking, 'id' | 'confirmationCode'>
): string {
  if (booking.confirmationCode) return booking.confirmationCode;
  const cleaned = booking.id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const tail = cleaned.slice(-6).padStart(6, '0');
  return `JJ-${tail}`;
}

export async function requestBookingEmails(
  idToken: string,
  payload: BookingEmailPayload
): Promise<EmailDispatchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const res = await fetch('/api/booking-confirmation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (res.status === 404 || res.status === 405) {
      return { status: 'not_configured' };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      if (res.status >= 500) {
        return {
          status: 'failed',
          reason: `http_${res.status}`,
          detail: `Email server returned HTTP ${res.status}.`,
        };
      }
      return { status: 'not_configured' };
    }

    const data = (await res.json()) as {
      sent?: boolean;
      reason?: string;
      detail?: string;
      recipients?: string[];
    };

    if (res.ok && data.sent && Array.isArray(data.recipients)) {
      return { status: 'sent', recipients: data.recipients };
    }
    if (data.reason === 'not_configured') {
      return { status: 'not_configured' };
    }
    return {
      status: 'failed',
      reason: data.reason || `http_${res.status}`,
      detail: data.detail || `Email delivery failed (HTTP ${res.status}).`,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      status: 'failed',
      reason: isAbort ? 'timeout' : 'network_error',
      detail: isAbort
        ? 'Email request timed out. Please use the email button below.'
        : 'Could not reach the email service. Please check your connection or use the email button below.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function buildConfirmationMailtoHref(
  payload: BookingEmailPayload,
  adminEmails: string[]
): string {
  const guestEmail = payload.guestEmail.trim().toLowerCase();
  const uniqueAdmins = Array.from(
    new Set(
      adminEmails
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes('@') && e !== guestEmail)
    )
  );
  const durationLabel =
    payload.itemType === 'tour'
      ? 'Single departure'
      : payload.itemType === 'stay'
      ? `${payload.daysOrNights} night(s)`
      : `${payload.daysOrNights} day(s)`;

  const subject = `JoyfulJourneys Booking Confirmation ${payload.confirmationCode}`;
  const lines = [
    `Hello ${payload.guestName},`,
    '',
    'Thank you for booking with JoyfulJourneys in Ubud, Bali!',
    '',
    `Confirmation #: ${payload.confirmationCode}`,
    `Item: ${payload.itemTitle} (${payload.itemType})`,
    `Start Date: ${payload.startDate}`,
    `Duration: ${durationLabel}`,
    `Quantity: ${payload.quantity}`,
    `Estimated Total: $${payload.totalUsd} USD`,
    ...(payload.notes ? [`Notes: ${payload.notes}`] : []),
    '',
    'We look forward to welcoming you in Ubud, Bali.',
    'JoyfulJourneys Team',
  ];

  // Use encodeURIComponent (%20) instead of URLSearchParams (+) so mail clients render spaces properly
  const queryParts: string[] = [];
  if (uniqueAdmins.length > 0) {
    queryParts.push(`cc=${encodeURIComponent(uniqueAdmins.join(','))}`);
  }
  queryParts.push(`subject=${encodeURIComponent(subject)}`);
  queryParts.push(`body=${encodeURIComponent(lines.join('\r\n'))}`);
  return `mailto:${encodeURIComponent(guestEmail)}?${queryParts.join('&')}`;
}
