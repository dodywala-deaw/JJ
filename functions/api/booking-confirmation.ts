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

interface JwkKey extends JsonWebKey {
  kid?: string;
}

const DEFAULT_ADMIN_EMAILS = ['dody.wala@gmail.com'];
const DEFAULT_FROM_EMAIL = 'JoyfulJourneys <bookings@joyfuljourneys.deawdigital.com>';
const CONFIRMATION_RE = /^JJ-[0-9]{8}-[A-Z0-9]{4}$/;
const DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAMED_FROM_RE = /^([^<>]+?)\s*<([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)>$/;
const FIREBASE_PROJECT_ID = 'serene-axe-fvc14';
const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MAX_BODY_BYTES = 8192;
const UPSTREAM_TIMEOUT_MS = 8000;

let cachedJwks: { keys: Map<string, JwkKey>; expiresAtMs: number } | null = null;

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

function normalizeFromEmail(raw?: string): string {
  if (!raw) return DEFAULT_FROM_EMAIL;

  let cleaned = raw
    .trim()
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");

  // Strip wrapping quotes, backticks, or markdown bold copied from docs/dashboard
  cleaned = cleaned.replace(/^[`"'*]+|[`"'*]+$/g, '').trim();

  if (!cleaned) return DEFAULT_FROM_EMAIL;

  // Already plain email@example.com
  if (EMAIL_RE.test(cleaned)) {
    return cleaned.toLowerCase();
  }

  // Standard "Display Name <email@example.com>"
  const namedMatch = cleaned.match(NAMED_FROM_RE);
  if (namedMatch) {
    const displayName = namedMatch[1].replace(/[`"'*]/g, '').trim();
    const email = namedMatch[2].trim().toLowerCase();
    if (EMAIL_RE.test(email)) {
      return displayName ? `${displayName} <${email}>` : email;
    }
  }

  // Recover if angle brackets were dropped or mangled (e.g. "JoyfulJourneys bookings@domain.com")
  const embeddedEmail = cleaned.match(/([^\s<>@"'`*,;]+@[^\s<>@"'`*,;]+\.[^\s<>@"'`*,;]+)/);
  if (embeddedEmail) {
    const email = embeddedEmail[1].trim().toLowerCase();
    if (EMAIL_RE.test(email)) {
      const displayName = cleaned
        .replace(embeddedEmail[0], '')
        .replace(/[<>`"'*]/g, '')
        .trim();
      return displayName ? `${displayName} <${email}>` : email;
    }
  }

  console.error('Invalid BOOKING_FROM_EMAIL format, falling back to default:', raw);
  return DEFAULT_FROM_EMAIL;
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
    Number.isFinite(p.daysOrNights) &&
    p.daysOrNights >= 1 &&
    p.daysOrNights <= 60 &&
    typeof p.quantity === 'number' &&
    Number.isFinite(p.quantity) &&
    p.quantity >= 1 &&
    p.quantity <= 10 &&
    typeof p.totalUsd === 'number' &&
    Number.isFinite(p.totalUsd) &&
    p.totalUsd >= 1 &&
    p.totalUsd <= 20000 &&
    (p.notes === undefined || (typeof p.notes === 'string' && p.notes.length <= 500))
  );
}

function base64UrlToUint8Array(segment: string): Uint8Array | null {
  try {
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  } catch {
    return null;
  }
}

function decodeJwtJson(segment: string): Record<string, unknown> | null {
  const bytes = base64UrlToUint8Array(segment);
  if (!bytes) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = UPSTREAM_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  maxAttempts = 2
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetchWithTimeout(url, init);
      if (!isRetryableStatus(res.status) || attempt === maxAttempts) {
        return res;
      }
      const jitterMs = Math.floor(Math.random() * 120);
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt + jitterMs));
    } catch (err) {
      lastError = err;
      if (attempt === maxAttempts) {
        throw err;
      }
      const jitterMs = Math.floor(Math.random() * 120);
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt + jitterMs));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Upstream request failed');
}

async function getFirebaseJwks(forceRefresh = false): Promise<Map<string, JwkKey>> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && cachedJwks.expiresAtMs > now) {
    return cachedJwks.keys;
  }

  const res = await fetchWithRetry(FIREBASE_JWKS_URL, { method: 'GET' });
  if (!res.ok) {
    throw new Error(`JWKS fetch failed with HTTP ${res.status}`);
  }
  const data = (await res.json()) as { keys?: JwkKey[] };
  const map = new Map<string, JwkKey>();
  for (const key of data.keys || []) {
    if (typeof key.kid === 'string') {
      map.set(key.kid, key);
    }
  }

  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.min(3600, Math.max(60, Number(maxAgeMatch[1]))) : 900;
  cachedJwks = { keys: map, expiresAtMs: now + ttlSec * 1000 };
  return map;
}

type AuthCheckResult =
  | { ok: true; uid: string; email: string }
  | { ok: false; status: 401 | 503; reason: string; detail: string };

async function verifyBearerToken(
  authHeader: string | null,
  apiKey?: string
): Promise<AuthCheckResult> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      reason: 'unauthorized',
      detail: 'Missing authorization token. Please sign in and try again.',
    };
  }

  const token = authHeader.slice(7).trim();
  const segments = token.split('.');
  if (segments.length !== 3) {
    return {
      ok: false,
      status: 401,
      reason: 'unauthorized',
      detail: 'Invalid authorization token format.',
    };
  }

  const [headerSeg, payloadSeg, sigSeg] = segments;
  const header = decodeJwtJson(headerSeg);
  const claims = decodeJwtJson(payloadSeg);
  const sigBytes = base64UrlToUint8Array(sigSeg);
  const nowSec = Math.floor(Date.now() / 1000);

  if (
    !header ||
    header.alg !== 'RS256' ||
    typeof header.kid !== 'string' ||
    !claims ||
    !sigBytes ||
    typeof claims.exp !== 'number' ||
    claims.exp <= nowSec ||
    typeof claims.iat !== 'number' ||
    claims.iat > nowSec + 300 ||
    claims.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
    claims.aud !== FIREBASE_PROJECT_ID ||
    typeof claims.sub !== 'string' ||
    claims.sub.length < 1 ||
    typeof claims.email !== 'string' ||
    !EMAIL_RE.test(claims.email.trim()) ||
    claims.email_verified !== true
  ) {
    return {
      ok: false,
      status: 401,
      reason: 'unauthorized',
      detail: 'Please sign in with a verified Google account.',
    };
  }

  try {
    let jwks = await getFirebaseJwks(false);
    let jwk = jwks.get(header.kid);
    if (!jwk) {
      jwks = await getFirebaseJwks(true);
      jwk = jwks.get(header.kid);
    }
    if (!jwk) {
      return {
        ok: false,
        status: 401,
        reason: 'unauthorized',
        detail: 'Unable to verify sign-in token key.',
      };
    }

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const signedData = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
    const sigBuffer = new ArrayBuffer(sigBytes.byteLength);
    new Uint8Array(sigBuffer).set(sigBytes);
    const isValidSig = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      sigBuffer,
      signedData
    );
    if (!isValidSig) {
      return {
        ok: false,
        status: 401,
        reason: 'unauthorized',
        detail: 'Sign-in token signature verification failed.',
      };
    }
  } catch (err) {
    console.error('JWKS verification unavailable', err instanceof Error ? err.message : String(err));
    return {
      ok: false,
      status: 503,
      reason: 'auth_service_unavailable',
      detail: 'Sign-in verification service is temporarily unavailable.',
    };
  }

  const trimmedApiKey = apiKey?.trim();
  if (trimmedApiKey) {
    try {
      const lookupRes = await fetchWithRetry(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(trimmedApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: token }),
        }
      );
      if (isRetryableStatus(lookupRes.status)) {
        return {
          ok: false,
          status: 503,
          reason: 'auth_service_unavailable',
          detail: 'Firebase authentication check is temporarily unavailable.',
        };
      }
      if (!lookupRes.ok) {
        return {
          ok: false,
          status: 401,
          reason: 'unauthorized',
          detail: 'Your sign-in session is no longer valid. Please sign in again.',
        };
      }
    } catch (err) {
      console.error(
        'Identity Toolkit lookup failed',
        err instanceof Error ? err.message : String(err)
      );
      return {
        ok: false,
        status: 503,
        reason: 'auth_service_unavailable',
        detail: 'Firebase authentication check timed out.',
      };
    }
  }

  return { ok: true, uid: claims.sub, email: claims.email.trim().toLowerCase() };
}

export async function onRequestPost(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const { request, env } = context;
  const authResult = await verifyBearerToken(
    request.headers.get('Authorization'),
    env.FIREBASE_API_KEY
  );
  if (!authResult.ok) {
    console.error('booking-confirmation rejected:', authResult.reason, authResult.status);
    return jsonResponse(
      { sent: false, reason: authResult.reason, detail: authResult.detail },
      authResult.status
    );
  }

  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      return jsonResponse({ sent: false, reason: 'payload_too_large' }, 413);
    }
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse({ sent: false, reason: 'invalid_json' }, 400);
  }

  if (rawBody.length > MAX_BODY_BYTES) {
    return jsonResponse({ sent: false, reason: 'payload_too_large' }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ sent: false, reason: 'invalid_json' }, 400);
  }

  if (!isValidPayload(body)) {
    return jsonResponse({ sent: false, reason: 'invalid_payload' }, 400);
  }

  const resendApiKey = env.RESEND_API_KEY?.trim();
  if (!resendApiKey) {
    return jsonResponse({ sent: false, reason: 'not_configured' }, 200);
  }

  const configuredAdmins = env.ADMIN_EMAILS
    ? env.ADMIN_EMAILS.split(',')
        .map((e) => e.trim().toLowerCase())
        .filter((e) => EMAIL_RE.test(e))
    : DEFAULT_ADMIN_EMAILS;

  const guestEmail = body.guestEmail.trim().toLowerCase();
  const isCallerAdmin = configuredAdmins.includes(authResult.email);
  if (guestEmail !== authResult.email && !isCallerAdmin) {
    return jsonResponse(
      {
        sent: false,
        reason: 'forbidden',
        detail: 'Confirmation emails may only be sent to your signed-in account email.',
      },
      403
    );
  }
  const ccAdmins = Array.from(new Set(configuredAdmins)).filter((e) => e !== guestEmail);
  const fromEmail = normalizeFromEmail(env.BOOKING_FROM_EMAIL);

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
    const resendRes = await fetchWithRetry('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': body.confirmationCode,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [guestEmail],
        ...(ccAdmins.length > 0 ? { bcc: ccAdmins } : {}),
        reply_to: guestEmail,
        subject: `JoyfulJourneys Confirmation ${body.confirmationCode}`,
        html,
        text,
      }),
    });

    if (!resendRes.ok) {
      const resendReqId = resendRes.headers.get('x-resend-request-id') || '';
      const contentType = resendRes.headers.get('content-type') || '';
      let providerMessage = '';
      if (contentType.includes('application/json')) {
        try {
          const errBody = (await resendRes.json()) as { message?: unknown; name?: unknown };
          if (typeof errBody.message === 'string') {
            providerMessage = errBody.message.slice(0, 320);
          } else if (typeof errBody.name === 'string') {
            providerMessage = errBody.name.slice(0, 120);
          }
        } catch {
          // ignore parse errors
        }
      } else {
        try {
          providerMessage = (await resendRes.text()).slice(0, 240).trim();
        } catch {
          // ignore read errors
        }
      }

      console.error(
        'Resend error',
        resendRes.status,
        providerMessage || resendRes.statusText,
        'from:',
        fromEmail,
        'reqId:',
        resendReqId
      );

      const isTestSender = fromEmail.toLowerCase().includes('onboarding@resend.dev');
      const isInvalidFrom = providerMessage.toLowerCase().includes('invalid `from`');
      const hint =
        isTestSender && (resendRes.status === 403 || resendRes.status === 422)
          ? ' (Verify a domain in Resend and update BOOKING_FROM_EMAIL so guests and admins can receive emails.)'
          : isInvalidFrom
          ? ` (Received sender: ${fromEmail})`
          : '';

      const responseStatus =
        resendRes.status === 429
          ? 429
          : resendRes.status >= 500
          ? 503
          : 502;

      return jsonResponse(
        {
          sent: false,
          reason: `provider_error_${resendRes.status}`,
          providerStatus: resendRes.status,
          detail: `${providerMessage || `Email provider returned HTTP ${resendRes.status}`}${hint}`,
        },
        responseStatus
      );
    }

    return jsonResponse({
      sent: true,
      recipients: [guestEmail],
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const message = isAbort
      ? 'Email provider timed out. Please try again shortly.'
      : err instanceof Error
      ? err.message.slice(0, 160)
      : 'Network error';
    console.error('Resend request failed', message);
    return jsonResponse(
      { sent: false, reason: isAbort ? 'provider_timeout' : 'provider_error', detail: message },
      503
    );
  }
}
