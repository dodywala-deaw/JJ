interface Env {
  RESEND_API_KEY?: string;
  BOOKING_FROM_EMAIL?: string;
  ADMIN_EMAILS?: string;
  FIREBASE_API_KEY?: string;
}

interface BookingEmailRequest {
  confirmationCode: string;
  guestName: string;
  guestEmail: string;
  itemType: 'stay' | 'tour' | 'scooter';
  itemTitle: string;
  startDate: string;
  daysOrNights: number;
  quantity: number;
  totalUsd: number;
  notes?: string;
}

const DEFAULT_ADMIN_EMAILS = ['dody.wala@gmail.com', 'deawdigital@gmail.com'];
const CONFIRMATION_RE = /^JJ-[0-9]{8}-[A-Z0-9]{4}$/;
const DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function isValidPayload(data: unknown): data is BookingEmailRequest {
  if (!data || typeof data !== 'object') return false;
  const p = data as Record<string, unknown>;
  return (
    typeof p.confirmationCode === 'string' &&
    CONFIRMATION_RE.test(p.confirmationCode) &&
    typeof p.guestName === 'string' &&
    p.guestName.trim().length >= 2 &&
    p.guestName.length <= 120 &&
    typeof p.guestEmail === 'string' &&
    EMAIL_RE.test(p.guestEmail.trim()) &&
    p.guestEmail.length <= 160 &&
    (p.itemType === 'stay' || p.itemType === 'tour' || p.itemType === 'scooter') &&
    typeof p.itemTitle === 'string' &&
    p.itemTitle.trim().length >= 2 &&
    p.itemTitle.length <= 140 &&
    typeof p.startDate === 'string' &&
    DATE_RE.test(p.startDate) &&
    typeof p.daysOrNights === 'number' &&
    p.daysOrNights >= 1 &&
    p.daysOrNights <= 60 &&
    typeof p.quantity === 'number' &&
    p.quantity >= 1 &&
    p.quantity <= 10 &&
    typeof p.totalUsd === 'number' &&
    p.totalUsd >= 1 &&
    p.totalUsd <= 20000 &&
    (p.notes === undefined || (typeof p.notes === 'string' && p.notes.length <= 500))
  );
}

const FIREBASE_PROJECT_ID = 'serene-axe-fvc14';

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function verifyBearerToken(authHeader: string | null, apiKey?: string): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const segments = token.split('.');
  if (segments.length !== 3) return false;

  const claims = decodeJwtPayload(token);
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !claims ||
    typeof claims.exp !== 'number' ||
    claims.exp <= nowSec ||
    claims.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
    claims.aud !== FIREBASE_PROJECT_ID ||
    claims.email_verified !== true
  ) {
    return false;
  }

  if (!apiKey) return true;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function onRequestPost(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const { request, env } = context;
  const isAuthed = await verifyBearerToken(
    request.headers.get('Authorization'),
    env.FIREBASE_API_KEY
  );
  if (!isAuthed) {
    console.error('booking-confirmation rejected: unauthorized');
    return jsonResponse(
      { sent: false, reason: 'unauthorized', detail: 'Please sign in with a verified Google account.' },
      401
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ sent: false, reason: 'invalid_json' }, 400);
  }

  if (!isValidPayload(body)) {
    return jsonResponse({ sent: false, reason: 'invalid_payload' }, 400);
  }

  if (!env.RESEND_API_KEY) {
    return jsonResponse({ sent: false, reason: 'not_configured' }, 200);
  }

  const configuredAdmins = env.ADMIN_EMAILS
    ? env.ADMIN_EMAILS.split(',')
        .map((e) => e.trim().toLowerCase())
        .filter((e) => EMAIL_RE.test(e))
    : DEFAULT_ADMIN_EMAILS;

  const guestEmail = body.guestEmail.trim().toLowerCase();
  const ccAdmins = Array.from(new Set(configuredAdmins)).filter((e) => e !== guestEmail);
  const fromEmail = env.BOOKING_FROM_EMAIL?.trim() || 'JoyfulJourneys <onboarding@resend.dev>';

  const durationText =
    body.itemType === 'tour'
      ? 'Single departure'
      : body.itemType === 'stay'
      ? `${body.daysOrNights} night(s)`
      : `${body.daysOrNights} day(s)`;

  const notesHtml = body.notes?.trim()
    ? `<tr><td style="padding:8px 0;color:#4A5E52;">Notes</td><td style="padding:8px 0;color:#14231B;text-align:right;">${escapeHtml(body.notes.trim())}</td></tr>`
    : '';

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#F5F7F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#14231B;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #DCE4DE;border-radius:16px;overflow:hidden;">
      <div style="background:#14532D;padding:24px 28px;color:#FFFFFF;">
        <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#FBBF24;font-weight:600;">JoyfulJourneys · Ubud, Bali</div>
        <h1 style="margin:8px 0 0;font-size:22px;font-weight:600;">Booking Confirmed</h1>
      </div>
      <div style="padding:28px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Hello ${escapeHtml(body.guestName.trim())}, thank you for reserving with us! Here are your booking details:</p>
        <div style="background:#E5EFE8;border:1px solid #C7DACB;border-radius:12px;padding:14px 18px;margin:0 0 20px;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#364A3E;">Confirmation Number</div>
          <div style="font-size:22px;font-weight:700;color:#14532D;letter-spacing:0.04em;margin-top:2px;">${escapeHtml(body.confirmationCode)}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <tr style="border-bottom:1px solid #DCE4DE;"><td style="padding:8px 0;color:#4A5E52;">Reservation</td><td style="padding:8px 0;color:#14231B;font-weight:600;text-align:right;">${escapeHtml(body.itemTitle.trim())}</td></tr>
          <tr style="border-bottom:1px solid #DCE4DE;"><td style="padding:8px 0;color:#4A5E52;">Type</td><td style="padding:8px 0;color:#14231B;text-transform:capitalize;text-align:right;">${escapeHtml(body.itemType)}</td></tr>
          <tr style="border-bottom:1px solid #DCE4DE;"><td style="padding:8px 0;color:#4A5E52;">Start Date</td><td style="padding:8px 0;color:#14231B;text-align:right;">${escapeHtml(body.startDate)}</td></tr>
          <tr style="border-bottom:1px solid #DCE4DE;"><td style="padding:8px 0;color:#4A5E52;">Duration</td><td style="padding:8px 0;color:#14231B;text-align:right;">${escapeHtml(durationText)}</td></tr>
          <tr style="border-bottom:1px solid #DCE4DE;"><td style="padding:8px 0;color:#4A5E52;">Quantity</td><td style="padding:8px 0;color:#14231B;text-align:right;">${body.quantity}</td></tr>
          ${notesHtml}
          <tr><td style="padding:12px 0 0;color:#14231B;font-weight:600;">Estimated Total</td><td style="padding:12px 0 0;color:#14532D;font-size:18px;font-weight:700;text-align:right;">$${body.totalUsd} USD</td></tr>
        </table>
        <p style="margin:24px 0 0;font-size:12px;color:#4A5E52;line-height:1.5;">Please keep your confirmation number handy for check-in or tour/scooter pickup. Our front desk team has also received a copy of this reservation.</p>
      </div>
    </div>
  </body>
</html>`;

  const text = [
    `JoyfulJourneys Booking Confirmation`,
    `Confirmation #: ${body.confirmationCode}`,
    `Guest: ${body.guestName.trim()} (${guestEmail})`,
    `Reservation: ${body.itemTitle.trim()} (${body.itemType})`,
    `Start Date: ${body.startDate}`,
    `Duration: ${durationText}`,
    `Quantity: ${body.quantity}`,
    body.notes?.trim() ? `Notes: ${body.notes.trim()}` : '',
    `Estimated Total: $${body.totalUsd} USD`,
    '',
    'Ubud, Bali — We look forward to welcoming you!',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [guestEmail],
        ...(ccAdmins.length > 0 ? { cc: ccAdmins } : {}),
        reply_to: guestEmail,
        subject: `JoyfulJourneys Confirmation ${body.confirmationCode}`,
        html,
        text,
      }),
    });

    if (!resendRes.ok) {
      let providerMessage = '';
      try {
        const errBody = (await resendRes.json()) as { message?: unknown };
        if (typeof errBody.message === 'string') {
          providerMessage = errBody.message.slice(0, 220);
        }
      } catch {
        // ignore parse errors
      }
      console.error('Resend error', resendRes.status, providerMessage, 'from:', fromEmail);
      const isTestSender = fromEmail.toLowerCase().includes('onboarding@resend.dev');
      const hint =
        isTestSender && (resendRes.status === 403 || resendRes.status === 422)
          ? ' (Verify a domain in Resend and update BOOKING_FROM_EMAIL so guests and both admins can receive emails.)'
          : '';
      return jsonResponse(
        {
          sent: false,
          reason: `provider_error_${resendRes.status}`,
          detail: `${providerMessage || `Email provider returned HTTP ${resendRes.status}`}${hint}`,
        },
        502
      );
    }

    return jsonResponse({
      sent: true,
      recipients: [guestEmail, ...ccAdmins],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 160) : 'Network error';
    console.error('Resend request failed', message);
    return jsonResponse({ sent: false, reason: 'provider_error', detail: message }, 502);
  }
}
