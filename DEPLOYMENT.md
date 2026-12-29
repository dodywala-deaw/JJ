# Publishing JoyfulJourneys on GitHub & Cloudflare Pages (Free Tier)

JoyfulJourneys is a static React + Vite application with zero runtime server required. You can host it free of charge on **Cloudflare Pages** directly from GitHub.

## 1. Transfer to GitHub
Use the **GitHub** button in AI Studio to push this repository to your GitHub account.

## 2. Deploy Free on Cloudflare Pages
1. Open the Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select your JoyfulJourneys GitHub repository.
3. Configure the build settings:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Click **Save and Deploy**.

Cloudflare automatically uses:
- `wrangler.jsonc` + `worker.ts` for SPA routing (`single-page-application`) and the `/api/booking-confirmation` email endpoint on Cloudflare Workers (and `functions/api/booking-confirmation.ts` if deployed via legacy Cloudflare Pages).
- `public/_headers` for long-term image/asset caching and security headers.

## 3. Free-Tier Configuration Notes
- **Firebase (Spark Free Plan):** Add your new `*.workers.dev` / `*.pages.dev` domain (and custom domain, if any) under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works in production.
- **Interactive Map ($0 Option):**
  - If you leave `VITE_GOOGLE_MAPS_API_KEY` **unset** in Cloudflare Pages environment variables, the map automatically falls back to a **free interactive OpenStreetMap embed** centered on Ubud, Bali — no billing account or API key required.
  - If you prefer live Google Maps nearby place search, set `VITE_GOOGLE_MAPS_API_KEY` in **Cloudflare Pages → Settings → Environment variables** and restrict the key to your Cloudflare domain.
- **Booking Confirmation Emails (Free Tier via Resend):**
  - The repository includes `functions/api/booking-confirmation.ts`, a Cloudflare Pages Function that automatically emails the guest and both admins when a booking is submitted.
  - Create a free account at **resend.com** (3,000 emails/month free), **verify your sender domain** (Resend's test sender `onboarding@resend.dev` can only deliver to your own Resend account email, not guests or a second admin), and add these environment variables in **Cloudflare Pages → Settings → Environment variables**:
    - `RESEND_API_KEY` (encrypted secret)
    - `BOOKING_FROM_EMAIL` (e.g. `JoyfulJourneys <bookings@yourdomain.com>`)
    - `ADMIN_EMAILS` (default: `dody.wala@gmail.com,deawdigital@gmail.com`)
    - `FIREBASE_API_KEY` (recommended: enables full server-side Firebase ID token verification)
