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

Cloudflare Pages automatically uses:
- `public/_redirects` for single-page app routing.
- `public/_headers` for long-term image/asset caching and security headers.

## 3. Free-Tier Configuration Notes
- **Firebase (Spark Free Plan):** Add your new `*.pages.dev` domain (and custom domain, if any) under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works in production.
- **Interactive Map ($0 Option):**
  - If you leave `VITE_GOOGLE_MAPS_API_KEY` **unset** in Cloudflare Pages environment variables, the map automatically falls back to a **free interactive OpenStreetMap embed** centered on Ubud, Bali — no billing account or API key required.
  - If you prefer live Google Maps nearby place search, set `VITE_GOOGLE_MAPS_API_KEY` in **Cloudflare Pages → Settings → Environment variables** and restrict the key to your Cloudflare domain.
