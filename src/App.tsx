import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import { ChevronRight, Globe, ShieldCheck, X } from 'lucide-react';
import { auth, db, googleProvider } from './lib/firebase';
import { ensureCatalogSeeded } from './lib/seedCatalog';
import { wipeAllBookingsAndResetStock } from './lib/bookingsCleanup';
import {
  GALLERY_ITEMS,
  IMAGE_MAP,
  PRIMARY_ADMIN_EMAIL,
  SEED_ACTIVITIES,
  SEED_ADMIN_SLOTS,
  SEED_REVIEWS,
  SEED_SCOOTERS,
  SEED_SETTINGS,
  SEED_STAYS,
  SEED_TOURS,
} from './data/seedData';
import { LOCALE_OPTIONS, TRANSLATIONS } from './data/translations';
import type {
  ActivityCategory,
  ActivityGuide,
  AdminSlot,
  BookingItemType,
  Locale,
  Review,
  Scooter,
  SiteSettings,
  Stay,
  Tour,
  TourDifficulty,
  TourDurationCategory,
} from './types/hostel';
import { Navbar } from './components/Navbar';
import { MediaImage } from './components/MediaImage';
import { AttractionsMap } from './components/AttractionsMap';
import { BookingModal } from './components/BookingModal';
import { MyBookingsModal } from './components/MyBookingsModal';
import { ReviewSection } from './components/ReviewSection';
import { SupportChatWidget } from './components/SupportChatWidget';
import { AdminConsoleModal } from './components/AdminConsoleModal';
import { IDLE_COPY, IdleSessionGuard } from './components/IdleSessionGuard';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';

function getInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem('jj_locale') as Locale | null;
    if (saved && saved in TRANSLATIONS) return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(getInitialLocale);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Auth & RBAC (2 assigned editors)
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminSlots, setAdminSlots] = useState<AdminSlot[]>(SEED_ADMIN_SLOTS);
  const [authError, setAuthError] = useState<string | null>(null);
  const [idleLoggedOut, setIdleLoggedOut] = useState(false);
  const [confirmClear80, setConfirmClear80] = useState(false);
  const [clearing80, setClearing80] = useState(false);
  const [clearNotice, setClearNotice] = useState<string | null>(null);
  const seededUidRef = useRef<string | null>(null);

  // Live Firestore catalog (defaults smoothly to SEED_* until synced)
  const [stays, setStays] = useState<Stay[]>(SEED_STAYS);
  const [tours, setTours] = useState<Tour[]>(SEED_TOURS);
  const [scooters, setScooters] = useState<Scooter[]>(SEED_SCOOTERS);
  const [activities, setActivities] = useState<ActivityGuide[]>(SEED_ACTIVITIES);
  const [reviews, setReviews] = useState<Review[]>(SEED_REVIEWS);
  const [settings, setSettings] = useState<SiteSettings>(SEED_SETTINGS);
  const [refreshTick, setRefreshTick] = useState(0);

  // Interactive filters
  const [tourDifficulty, setTourDifficulty] = useState<'all' | TourDifficulty>('all');
  const [tourDuration, setTourDuration] = useState<'all' | TourDurationCategory>('all');
  const [guideCategory, setGuideCategory] = useState<'all' | ActivityCategory>('all');

  // Modals & lightbox
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingType, setBookingType] = useState<BookingItemType>('stay');
  const [bookingItemId, setBookingItemId] = useState<string | undefined>(undefined);
  const [myBookingsOpen, setMyBookingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [lightboxKey, setLightboxKey] = useState<string | null>(null);

  const t = TRANSLATIONS[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem('jj_locale', locale);
    } catch {
      // ignore storage errors
    }
  }, [locale]);

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Firebase Auth listener + admin role verification
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser || !nextUser.emailVerified) {
        setIsAdmin(false);
        return;
      }
      const email = (nextUser.email || '').toLowerCase();
      const removedAdmins = new Set(['deawdigital@gmail.com', 'host.editor@joyfuljourneys.id']);
      if (email === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
        setIsAdmin(true);
        try {
          const secSnap = await getDoc(doc(db, 'adminSlots', 'secondary'));
          if (secSnap.exists()) {
            const sec = secSnap.data() as AdminSlot;
            if (!removedAdmins.has(sec.email.toLowerCase())) {
              setAdminSlots([
                SEED_ADMIN_SLOTS[0],
                { slot: 'secondary', email: sec.email, displayName: sec.displayName },
              ]);
            } else {
              setAdminSlots(SEED_ADMIN_SLOTS);
            }
          } else {
            setAdminSlots(SEED_ADMIN_SLOTS);
          }
        } catch {
          setAdminSlots(SEED_ADMIN_SLOTS);
        }
        return;
      }
      // Check if signed-in user matches the assigned secondary editor slot
      if (removedAdmins.has(email)) {
        setIsAdmin(false);
        return;
      }
      try {
        const secSnap = await getDoc(doc(db, 'adminSlots', 'secondary'));
        if (secSnap.exists()) {
          const sec = secSnap.data() as AdminSlot;
          if (sec.email.toLowerCase() === email) {
            setIsAdmin(true);
            setAdminSlots([
              SEED_ADMIN_SLOTS[0],
              { slot: 'secondary', email: sec.email, displayName: sec.displayName },
            ]);
            return;
          }
        }
      } catch {
        // Non-admin read is denied by security rules as expected
      }
      setIsAdmin(false);
    });
    return unsub;
  }, [refreshTick]);

  // Automatically initialize empty Firestore collections when an assigned admin signs in
  useEffect(() => {
    if (!user || !isAdmin || !user.emailVerified) return;
    if (seededUidRef.current === user.uid) return;
    seededUidRef.current = user.uid;
    const isPrimary = (user.email || '').toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();
    ensureCatalogSeeded(user, isPrimary, { overwriteCatalog: false })
      .then((didSeed) => {
        if (didSeed) {
          setRefreshTick((prev) => prev + 1);
        }
      })
      .catch(() => {
        seededUidRef.current = null;
      });
  }, [user, isAdmin]);

  // Real-time public listeners for stays, tours, scooters, activities, reviews, and settings
  useEffect(() => {
    const unsubStays = onSnapshot(
      query(collection(db, 'stays'), limit(20)),
      (snap) => {
        if (!snap.empty) {
          setStays(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Stay, 'id'>) })));
        }
      },
      () => {
        // Keep seeded fallback smoothly if offline or empty
      }
    );

    const unsubTours = onSnapshot(
      query(collection(db, 'tours'), limit(30)),
      (snap) => {
        if (!snap.empty) {
          setTours(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tour, 'id'>) })));
        }
      },
      () => {}
    );

    const unsubScooters = onSnapshot(
      query(collection(db, 'scooters'), limit(20)),
      (snap) => {
        if (!snap.empty) {
          setScooters(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Scooter, 'id'>) })));
        }
      },
      () => {}
    );

    const unsubActivities = onSnapshot(
      query(collection(db, 'activities'), limit(30)),
      (snap) => {
        if (!snap.empty) {
          setActivities(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityGuide, 'id'>) }))
          );
        }
      },
      () => {}
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), limit(30)),
      (snap) => {
        if (!snap.empty) {
          const rows = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Review, 'id'>),
          }));
          rows.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
          setReviews(rows);
        }
      },
      () => {}
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'main'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as SiteSettings;
          setSettings({
            welcomeNote: d.welcomeNote || SEED_SETTINGS.welcomeNote,
            deskHours: d.deskHours || SEED_SETTINGS.deskHours,
            phoneDisplay: d.phoneDisplay || SEED_SETTINGS.phoneDisplay,
            shuttleNote: d.shuttleNote || SEED_SETTINGS.shuttleNote,
          });
        }
      },
      () => {}
    );

    return () => {
      unsubStays();
      unsubTours();
      unsubScooters();
      unsubActivities();
      unsubReviews();
      unsubSettings();
    };
  }, [refreshTick]);

  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    setIdleLoggedOut(false);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const msg = err instanceof Error ? err.message : '';
      if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        return;
      }
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        setAuthError(
          `This domain (${window.location.hostname}) is not authorized for Google Sign-In yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
        );
        return;
      }
      if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch {
          setAuthError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
          return;
        }
      }
      if (code === 'auth/operation-not-allowed') {
        setAuthError('Google Sign-In is not enabled in Firebase Authentication settings.');
        return;
      }
      setAuthError(
        code
          ? `Sign-in could not be completed (${code}). Please try again.`
          : 'Sign-in could not be completed. Please try again.'
      );
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setIdleLoggedOut(false);
    setIsAdmin(false);
    try {
      await signOut(auth);
    } catch {
      // ignore transient sign-out errors and clear protected UI state
    }
    setAdminOpen(false);
    setMyBookingsOpen(false);
  }, []);

  const handleAutoSignOut = useCallback(async () => {
    setIsAdmin(false);
    setConfirmClear80(false);
    try {
      await signOut(auth);
    } catch {
      // ignore transient sign-out errors and clear protected UI state
    }
    setAdminOpen(false);
    setMyBookingsOpen(false);
    setIdleLoggedOut(true);
  }, []);

  const isPrimaryAdminUser =
    Boolean(user?.emailVerified) &&
    (user?.email || '').toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();

  const handleQuickClear80 = useCallback(async () => {
    if (!isPrimaryAdminUser || clearing80) return;
    setClearing80(true);
    setClearNotice(null);
    try {
      const result = await wipeAllBookingsAndResetStock();
      setConfirmClear80(false);
      setRefreshTick((prev) => prev + 1);
      setClearNotice(
        `Wiped ${result.deletedCount} booking(s) and reset ${result.resetItemsCount} stay/tour/scooter item(s) to full availability.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to clear bookings.';
      setClearNotice(`Could not wipe bookings: ${msg}`);
    } finally {
      setClearing80(false);
    }
  }, [clearing80, isPrimaryAdminUser]);

  const openBooking = useCallback((type: BookingItemType, itemId?: string) => {
    setBookingType(type);
    setBookingItemId(itemId);
    setBookingOpen(true);
  }, []);

  const filteredTours = useMemo(() => {
    return tours.filter((tour) => {
      const matchDiff = tourDifficulty === 'all' || tour.difficulty === tourDifficulty;
      const matchDur = tourDuration === 'all' || tour.durationCategory === tourDuration;
      return matchDiff && matchDur;
    });
  }, [tours, tourDifficulty, tourDuration]);

  const filteredActivities = useMemo(() => {
    if (guideCategory === 'all') return activities;
    return activities.filter((a) => a.category === guideCategory);
  }, [activities, guideCategory]);

  const minNightRate = useMemo(
    () => (stays.length ? Math.min(...stays.map((s) => s.pricePerNight)) : 22),
    [stays]
  );
  const totalTourSpots = useMemo(
    () => tours.reduce((sum, tr) => sum + Math.max(0, tr.spotsLeft), 0),
    [tours]
  );
  const totalScootersReady = useMemo(
    () => scooters.reduce((sum, sc) => sum + Math.max(0, sc.availableUnits), 0),
    [scooters]
  );
  const avgRating = useMemo(
    () =>
      reviews.length
        ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
        : '5.0',
    [reviews]
  );

  const activeLightbox = GALLERY_ITEMS.find((item) => item.id === lightboxKey);

  const content = (
    <div id="top" className="min-h-screen bg-[#F5F7F4] text-[#14231B]">
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <Navbar
          t={t}
          locale={locale}
          onLocaleChange={setLocale}
          onBookNow={() => {
            setChatOpen(false);
            openBooking(
              'stay',
              (stays.find((s) => Number(s.availableUnits) > 0) || stays[0])?.id
            );
          }}
          chatOpen={chatOpen}
          onToggleChat={() => setChatOpen((prev) => !prev)}
          isSignedIn={Boolean(user)}
          isAdmin={isAdmin}
          onSignIn={() => void handleSignIn()}
          onOpenMyBookings={() => setMyBookingsOpen(true)}
          onOpenAdmin={() => setAdminOpen(true)}
          onSignOut={() => void handleSignOut()}
        />

        <main>
          {/* Hero section with compact language + account utility bar */}
          <section className="pt-6 pb-12 sm:pt-8 sm:pb-16 lg:pb-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              {/* Quiet secondary bar for language selector & guest/editor account */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-[#DCE4DE]">
                <p className="text-xs font-medium text-[#4A5E52]">{t.hero.kicker}</p>

                <div className="flex flex-wrap items-center gap-4">
                  <div
                    role="group"
                    aria-label="Language switcher"
                    className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#E5EFE8]"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#14532D] ml-1.5 mr-0.5 hidden sm:block" aria-hidden="true" />
                    {LOCALE_OPTIONS.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setLocale(opt.code)}
                        className={`px-2 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                          locale === opt.code
                            ? 'bg-white text-[#14532D] shadow-sm'
                            : 'text-[#364A3E] hover:text-[#14532D]'
                        }`}
                      >
                        {opt.short}
                      </button>
                    ))}
                  </div>

                  {user ? (
                    <div className="flex items-center gap-3 text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => setMyBookingsOpen(true)}
                        className="text-[#14532D] hover:underline whitespace-nowrap"
                      >
                        {t.nav.myBookings}
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setAdminOpen(true)}
                          className="inline-flex items-center gap-1 text-[#92400E] hover:underline whitespace-nowrap"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          {t.nav.admin}
                        </button>
                      )}
                      {isPrimaryAdminUser &&
                        (confirmClear80 ? (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={clearing80}
                              onClick={() => void handleQuickClear80()}
                              className="px-2 py-0.5 rounded bg-red-700 text-white font-semibold hover:bg-red-800 disabled:opacity-50"
                            >
                              {clearing80 ? 'Wiping...' : 'Confirm wipe all'}
                            </button>
                            <button
                              type="button"
                              disabled={clearing80}
                              onClick={() => setConfirmClear80(false)}
                              className="text-[#4A5E52] hover:text-[#14231B]"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setClearNotice(null);
                              setConfirmClear80(true);
                            }}
                            className="px-2 py-0.5 rounded border border-red-200 bg-red-50 text-red-700 font-semibold hover:bg-red-100 whitespace-nowrap"
                          >
                            Wipe bookings
                          </button>
                        ))}
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        className="text-[#4A5E52] hover:text-[#14231B] whitespace-nowrap"
                      >
                        {t.nav.signOut}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSignIn()}
                      className="text-xs font-semibold text-[#14532D] hover:underline whitespace-nowrap"
                    >
                      {t.nav.signIn}
                    </button>
                  )}
                </div>
              </div>

              {clearNotice && (
                <div
                  role="status"
                  className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-[#C7DACB] bg-[#F2F7F4] px-4 py-2.5 text-xs font-medium text-[#14532D]"
                >
                  <span>{clearNotice}</span>
                  <button
                    type="button"
                    aria-label="Dismiss notice"
                    onClick={() => setClearNotice(null)}
                    className="p-0.5 text-[#364A3E] hover:text-[#14231B]"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {authError && (
                <p className="mb-6 text-xs font-medium text-red-700">{authError}</p>
              )}

              {idleLoggedOut && !user && (
                <div
                  role="status"
                  className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950"
                >
                  <span>{IDLE_COPY[locale].loggedOutNotice}</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleSignIn()}
                      className="font-semibold text-[#14532D] hover:underline whitespace-nowrap"
                    >
                      {IDLE_COPY[locale].signInAgain}
                    </button>
                    <button
                      type="button"
                      aria-label={IDLE_COPY[locale].dismiss}
                      onClick={() => setIdleLoggedOut(false)}
                      className="p-0.5 text-amber-800 hover:text-amber-950"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* Balanced 2-column hero split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                <div className="lg:col-span-5 flex flex-col justify-center">
                  <h1 className="font-display text-[clamp(2.25rem,4vw,3.6rem)] font-semibold leading-[1.08] tracking-tight text-[#14231B] mb-5">
                    {t.hero.title}
                  </h1>
                  <p className="text-base sm:text-lg text-[#4A5E52] leading-relaxed mb-8 max-w-xl">
                    {t.hero.subtitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        openBooking(
                          'stay',
                          (stays.find((s) => Number(s.availableUnits) > 0) || stays[0])?.id
                        )
                      }
                      className="px-6 py-3 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors whitespace-nowrap min-h-[44px]"
                    >
                      {t.hero.primaryCta}
                    </button>
                    <a
                      href="#tours"
                      className="inline-flex items-center gap-1 px-5 py-3 rounded-lg border border-[#DCE4DE] bg-white text-[#14231B] text-sm font-medium hover:border-[#14532D] transition-colors whitespace-nowrap min-h-[44px]"
                    >
                      {t.hero.secondaryCta}
                      <ChevronRight className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
                    </a>
                  </div>
                  <p className="mt-6 text-xs text-[#4A5E52] leading-relaxed max-w-md">
                    {settings.welcomeNote}
                  </p>
                </div>

                <div className="lg:col-span-7 min-h-[300px] sm:min-h-[380px] lg:min-h-[460px] rounded-2xl overflow-hidden border border-[#DCE4DE]">
                  <MediaImage
                    src={IMAGE_MAP.hero}
                    alt="Sunlit bamboo terrace and infinity pool overlooking rice fields at JoyfulJourneys Ubud"
                    loading="eager"
                    fetchPriority="high"
                    className="w-full h-full object-cover object-left scale-[1.04]"
                  />
                </div>
              </div>

              {/* Full-width 4-column live availability strip */}
              <div className="mt-10 pt-8 border-t border-[#DCE4DE] grid grid-cols-2 md:grid-cols-4 gap-6">
                <div>
                  <div className="font-display text-3xl font-semibold text-[#14532D] tabular-nums">
                    ${minNightRate}
                  </div>
                  <div className="text-xs text-[#4A5E52] mt-1">{t.hero.metricRateLabel}</div>
                </div>
                <div>
                  <div className="font-display text-3xl font-semibold text-[#B45309] tabular-nums">
                    {avgRating} / 5
                  </div>
                  <div className="text-xs text-[#4A5E52] mt-1">{t.hero.metricRatingLabel}</div>
                </div>
                <div>
                  <div className="font-display text-3xl font-semibold text-[#14532D] tabular-nums">
                    {totalTourSpots}
                  </div>
                  <div className="text-xs text-[#4A5E52] mt-1">{t.hero.metricToursLabel}</div>
                </div>
                <div>
                  <div className="font-display text-3xl font-semibold text-[#14532D] tabular-nums">
                    {totalScootersReady}
                  </div>
                  <div className="text-xs text-[#4A5E52] mt-1">{t.hero.metricScootersLabel}</div>
                </div>
              </div>
            </div>
          </section>

          {/* Stays Section */}
          <section id="stays" className="py-16 sm:py-24 bg-white border-t border-[#DCE4DE]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl mb-12">
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#14231B] mb-3">
                  {t.stays.heading}
                </h2>
                <p className="text-base text-[#4A5E52] leading-relaxed">{t.stays.lead}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {stays.map((stay) => {
                  const soldOut = stay.availableUnits <= 0;
                  return (
                    <article
                      key={stay.id}
                      className="flex flex-col border border-[#DCE4DE] rounded-xl overflow-hidden bg-white"
                    >
                      <div className="aspect-[4/3] overflow-hidden bg-[#E5EFE8]">
                        <MediaImage
                          src={IMAGE_MAP[stay.imageKey] || IMAGE_MAP.dorm}
                          alt={stay.title}
                          className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                        />
                      </div>
                      <div className="p-6 flex-1 flex flex-col">
                        <div className="text-xs text-[#4A5E52] mb-2 tabular-nums">
                          <span>{t.stays.capacityPrefix} {stay.capacity}</span>
                          <span aria-hidden="true"> · </span>
                          <span className={soldOut ? 'text-red-700 font-medium' : 'text-[#15803D] font-medium'}>
                            {soldOut ? t.stays.soldOut : `${stay.availableUnits} ${t.stays.available}`}
                          </span>
                        </div>
                        <h3 className="font-display text-xl font-semibold text-[#14231B] mb-1">
                          {stay.title}
                        </h3>
                        <p className="text-sm text-[#4A5E52] leading-relaxed mb-4 flex-1">
                          {stay.description}
                        </p>
                        <p className="text-xs text-[#4A5E52] pb-4 mb-4 border-b border-[#DCE4DE]">
                          {stay.highlights}
                        </p>
                        <div className="flex items-center justify-between gap-4">
                          <div className="tabular-nums">
                            <span className="font-display text-2xl font-semibold text-[#14532D]">
                              ${stay.pricePerNight}
                            </span>{' '}
                            <span className="text-xs text-[#4A5E52]">{t.stays.perNight}</span>
                          </div>
                          <button
                            type="button"
                            disabled={soldOut}
                            onClick={() => openBooking('stay', stay.id)}
                            className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-xs font-medium hover:bg-[#166534] disabled:opacity-40 transition-colors whitespace-nowrap min-h-[40px]"
                          >
                            {soldOut ? t.stays.soldOut : t.stays.bookRoom}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Guided Tours with Difficulty & Duration Filters */}
          <section id="tours" className="py-16 sm:py-24 bg-[#F5F7F4] border-t border-[#DCE4DE]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-10">
                <div className="max-w-2xl">
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#14231B] mb-3">
                    {t.tours.heading}
                  </h2>
                  <p className="text-base text-[#4A5E52] leading-relaxed">{t.tours.lead}</p>
                </div>

                {/* Filter Controls */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <div>
                    <span className="block text-[11px] font-medium text-[#4A5E52] mb-1">
                      {t.tours.difficultyLabel}
                    </span>
                    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E5EFE8]">
                      {(
                        [
                          { id: 'all', label: t.tours.all },
                          { id: 'easy', label: t.tours.easy },
                          { id: 'moderate', label: t.tours.moderate },
                          { id: 'challenging', label: t.tours.challenging },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTourDifficulty(opt.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            tourDifficulty === opt.id
                              ? 'bg-white text-[#14532D] shadow-sm'
                              : 'text-[#364A3E] hover:text-[#14532D]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] font-medium text-[#4A5E52] mb-1">
                      {t.tours.durationLabel}
                    </span>
                    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E5EFE8]">
                      {(
                        [
                          { id: 'all', label: t.tours.all },
                          { id: 'sunrise', label: t.tours.sunrise },
                          { id: 'half-day', label: t.tours.halfDay },
                          { id: 'full-day', label: t.tours.fullDay },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTourDuration(opt.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            tourDuration === opt.id
                              ? 'bg-white text-[#14532D] shadow-sm'
                              : 'text-[#364A3E] hover:text-[#14532D]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {filteredTours.length === 0 ? (
                <div className="py-12 text-center bg-white border border-[#DCE4DE] rounded-xl">
                  <p className="text-sm text-[#4A5E52] mb-4">{t.tours.emptyFilter}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setTourDifficulty('all');
                      setTourDuration('all');
                    }}
                    className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-xs font-medium"
                  >
                    {t.tours.resetFilters}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                  {filteredTours.map((tour) => {
                    const isFull = tour.spotsLeft <= 0;
                    return (
                      <article
                        key={tour.id}
                        className="flex flex-col border border-[#DCE4DE] rounded-xl overflow-hidden bg-white"
                      >
                        <div className="aspect-[4/3] overflow-hidden bg-[#E5EFE8]">
                          <MediaImage
                            src={IMAGE_MAP[tour.imageKey] || IMAGE_MAP.terrace}
                            alt={tour.title}
                            className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                          />
                        </div>
                        <div className="p-6 flex-1 flex flex-col">
                          <div className="text-xs text-[#4A5E52] mb-2 tabular-nums capitalize">
                            <span>{t.tours[tour.difficulty]}</span>
                            <span aria-hidden="true"> · </span>
                            <span>
                              {tour.durationHours} {t.tours.hours}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>{tour.departureTime}</span>
                          </div>
                          <h3 className="font-display text-xl font-semibold text-[#14231B] mb-2 leading-snug">
                            {tour.title}
                          </h3>
                          <p className="text-sm text-[#4A5E52] leading-relaxed mb-4 flex-1">
                            {tour.summary}
                          </p>
                          <div className="text-xs text-[#4A5E52] pb-4 mb-4 border-b border-[#DCE4DE]">
                            <span>{tour.ageGuide}</span>
                            <span aria-hidden="true"> · </span>
                            <span
                              className={
                                isFull
                                  ? 'text-red-700 font-semibold'
                                  : tour.spotsLeft <= 3
                                  ? 'text-[#B45309] font-semibold'
                                  : 'text-[#15803D] font-semibold'
                              }
                            >
                              {isFull ? t.tours.full : `${tour.spotsLeft} ${t.tours.spotsLeft}`}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <div className="tabular-nums">
                              <span className="font-display text-2xl font-semibold text-[#14532D]">
                                ${tour.priceUsd}
                              </span>{' '}
                              <span className="text-xs text-[#4A5E52]">{t.tours.perPerson}</span>
                            </div>
                            <button
                              type="button"
                              disabled={isFull}
                              onClick={() => openBooking('tour', tour.id)}
                              className="px-4 py-2 rounded-lg bg-[#D97706] text-white text-xs font-medium hover:bg-[#B45309] disabled:opacity-40 transition-colors whitespace-nowrap min-h-[40px]"
                            >
                              {isFull ? t.tours.full : t.tours.bookTour}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Scooter Fleet Section */}
          <section id="scooters" className="py-16 sm:py-24 bg-white border-t border-[#DCE4DE]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
                <div className="lg:col-span-5 flex flex-col justify-between">
                  <div>
                    <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#14231B] mb-3">
                      {t.scooters.heading}
                    </h2>
                    <p className="text-base text-[#4A5E52] leading-relaxed mb-6">
                      {t.scooters.lead}
                    </p>
                  </div>
                  <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#DCE4DE] bg-[#E5EFE8]">
                    <MediaImage
                      src={IMAGE_MAP.scooter}
                      alt="Clean modern automatic rental scooters parked in the sunlit Ubud hostel courtyard"
                      className="w-full h-full object-cover object-bottom"
                    />
                  </div>
                  <p className="text-xs text-[#4A5E52] mt-3">{t.scooters.helmetNote}</p>
                </div>

                <div className="lg:col-span-7 flex flex-col justify-center divide-y divide-[#DCE4DE]">
                  {scooters.map((sc) => {
                    const soldOut = sc.availableUnits <= 0;
                    return (
                      <div
                        key={sc.id}
                        className="py-6 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                      >
                        <div>
                          <div className="text-xs text-[#4A5E52] mb-1 tabular-nums">
                            <span>{sc.engineCc}cc</span>
                            <span aria-hidden="true"> · </span>
                            <span>{sc.transmission}</span>
                            <span aria-hidden="true"> · </span>
                            <span
                              className={
                                soldOut ? 'text-red-700 font-semibold' : 'text-[#15803D] font-semibold'
                              }
                            >
                              {soldOut
                                ? t.scooters.allRented
                                : `${sc.availableUnits} / ${sc.totalUnits} ${t.scooters.readyNow}`}
                            </span>
                          </div>
                          <h3 className="font-display text-2xl font-semibold text-[#14231B]">
                            {sc.model}
                          </h3>
                          <p className="text-sm text-[#4A5E52] mt-1">{sc.idealFor}</p>
                          <p className="text-xs text-[#4A5E52] mt-1">{sc.includes}</p>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                          <div className="tabular-nums">
                            <span className="font-display text-2xl font-semibold text-[#14532D]">
                              ${sc.dailyRateUsd}
                            </span>{' '}
                            <span className="text-xs text-[#4A5E52]">{t.scooters.perDay}</span>
                          </div>
                          <button
                            type="button"
                            disabled={soldOut}
                            onClick={() => openBooking('scooter', sc.id)}
                            className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-xs font-medium hover:bg-[#166534] disabled:opacity-40 transition-colors whitespace-nowrap min-h-[40px]"
                          >
                            {soldOut ? t.scooters.allRented : t.scooters.reserveScooter}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Local Activity Guide */}
          <section id="guide" className="py-16 sm:py-24 bg-[#F5F7F4] border-t border-[#DCE4DE]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10">
                <div className="max-w-2xl">
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#14231B] mb-3">
                    {t.guide.heading}
                  </h2>
                  <p className="text-base text-[#4A5E52] leading-relaxed">{t.guide.lead}</p>
                </div>

                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E5EFE8] self-start">
                  {(
                    [
                      { id: 'all', label: t.guide.all },
                      { id: 'culture', label: t.guide.culture },
                      { id: 'nature', label: t.guide.nature },
                      { id: 'wellness', label: t.guide.wellness },
                      { id: 'food', label: t.guide.food },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setGuideCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        guideCategory === cat.id
                          ? 'bg-white text-[#14532D] shadow-sm'
                          : 'text-[#364A3E] hover:text-[#14532D]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
                {filteredActivities.map((act, idx) => (
                  <article key={act.id} className="pt-5 border-t border-[#DCE4DE]">
                    <div className="text-xs text-[#4A5E52] mb-2">
                      <span className="font-semibold text-[#B45309] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="capitalize">{t.guide[act.category]}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{act.distanceText}</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#14231B] mb-1.5">
                      {act.title}
                    </h3>
                    <p className="text-sm text-[#4A5E52] leading-relaxed mb-2">{act.tip}</p>
                    <p className="text-xs font-medium text-[#14532D]">{act.bestTime}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>

          {/* Interactive Map of Nearby Attractions */}
          <AttractionsMap t={t} hasMapsKey={Boolean(MAPS_API_KEY)} />

          {/* Photo Gallery */}
          <section id="gallery" className="py-16 sm:py-24 bg-white border-t border-[#DCE4DE]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl mb-10">
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#14231B] mb-3">
                  {t.gallery.heading}
                </h2>
                <p className="text-base text-[#4A5E52] leading-relaxed">{t.gallery.lead}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {GALLERY_ITEMS.map((item) => {
                  const caption = t.gallery[item.captionKey];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLightboxKey(item.id)}
                      className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-[#DCE4DE] text-left bg-[#E5EFE8] focus-visible:outline-2 focus-visible:outline-[#14532D]"
                    >
                      <MediaImage
                        src={IMAGE_MAP[item.imageKey]}
                        alt={caption}
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                      />
                      <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/35 to-transparent text-white">
                        <p className="text-xs opacity-85">{item.location}</p>
                        <p className="text-sm font-medium leading-snug mt-0.5">{caption}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Guest Reviews */}
          <ReviewSection
            t={t}
            reviews={reviews}
            user={user}
            onSignIn={() => void handleSignIn()}
            onReviewAdded={(rev) => setReviews((prev) => [rev, ...prev])}
          />
        </main>

        {/* Quiet Footer */}
        <footer className="bg-[#0B2616] text-[#E5EFE8] py-12 border-t border-[#14532D]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {/* Top row matching the header layout */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 pb-8 border-b border-white/10">
              <a
                href="#top"
                className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-white whitespace-nowrap shrink-0 w-fit"
              >
                JoyfulJourneys
              </a>

              <nav
                aria-label="Footer navigation"
                className="flex flex-wrap items-center gap-x-7 gap-y-2 text-sm font-medium text-[#C7D7CC]"
              >
                <a
                  href="#stays"
                  className="hover:text-white hover:underline underline-offset-4 decoration-[#D97706] transition-colors whitespace-nowrap shrink-0"
                >
                  {t.nav.stays}
                </a>
                <a
                  href="#tours"
                  className="hover:text-white hover:underline underline-offset-4 decoration-[#D97706] transition-colors whitespace-nowrap shrink-0"
                >
                  {t.nav.tours}
                </a>
                <a
                  href="#scooters"
                  className="hover:text-white hover:underline underline-offset-4 decoration-[#D97706] transition-colors whitespace-nowrap shrink-0"
                >
                  {t.nav.scooters}
                </a>
                <a
                  href="#map"
                  className="hover:text-white hover:underline underline-offset-4 decoration-[#D97706] transition-colors whitespace-nowrap shrink-0"
                >
                  {t.nav.map}
                </a>
                <a
                  href="#reviews"
                  className="hover:text-white hover:underline underline-offset-4 decoration-[#D97706] transition-colors whitespace-nowrap shrink-0"
                >
                  {t.nav.reviews}
                </a>
              </nav>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {LOCALE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLocale(opt.code)}
                    className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                      locale === opt.code
                        ? 'bg-[#D97706] text-white'
                        : 'bg-white/10 text-[#DCE8DF] hover:bg-white/20'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Secondary details row */}
            <div className="pt-8 flex flex-col md:flex-row md:items-end md:justify-between gap-6">
              <div>
                <p className="text-sm text-[#C7D7CC] leading-relaxed mb-2">{t.footer.address}</p>
                <p className="text-xs text-[#A8BFAF]">
                  {settings.deskHours} · {settings.phoneDisplay}
                </p>
                <p className="text-xs text-[#A8BFAF] mt-1">{settings.shuttleNote}</p>
                <div className="flex flex-wrap items-center gap-4 mt-4">
                  <a
                    href={`https://wa.me/${settings.phoneDisplay.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="WhatsApp"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5EFE8] hover:text-[#FBBF24] transition-colors"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                    </svg>
                    WhatsApp
                  </a>
                  <a
                    href="https://instagram.com/joyfuljourneys.ubud"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5EFE8] hover:text-[#FBBF24] transition-colors"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                    </svg>
                    Instagram
                  </a>
                  <a
                    href="https://facebook.com/joyfuljourneys.ubud"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Facebook"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5EFE8] hover:text-[#FBBF24] transition-colors"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                    </svg>
                    Facebook
                  </a>
                </div>
              </div>

              <div className="text-xs text-[#A8BFAF] space-y-1 md:text-right">
                <p>© {new Date().getFullYear()} {t.footer.rights}</p>
                <p>{t.footer.mapsNotice}</p>
                <p>
                  Developed by{' '}
                  <a
                    href="https://deawdigital.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#E5EFE8] underline underline-offset-2 hover:text-[#FBBF24] transition-colors"
                  >
                    DEAW
                  </a>
                </p>
              </div>
            </div>
          </div>
        </footer>

        {/* Lightbox */}
        {activeLightbox && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setLightboxKey(null)}
            className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          >
            <button
              type="button"
              aria-label="Close photo"
              onClick={() => setLightboxKey(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="w-6 h-6" />
            </button>
            <div className="max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
              <MediaImage
                src={IMAGE_MAP[activeLightbox.imageKey]}
                alt={t.gallery[activeLightbox.captionKey]}
                className="w-full max-h-[75vh] object-contain rounded-lg"
              />
              <p className="text-center text-white text-sm mt-3">
                {t.gallery[activeLightbox.captionKey]} · {activeLightbox.location}
              </p>
            </div>
          </div>
        )}

        {/* Booking Modal */}
        <BookingModal
          open={bookingOpen}
          t={t}
          user={user}
          isAdmin={isAdmin}
          stays={stays}
          tours={tours}
          scooters={scooters}
          adminSlots={adminSlots}
          initialType={bookingType}
          initialItemId={bookingItemId}
          onClose={() => setBookingOpen(false)}
          onSignIn={() => void handleSignIn()}
          onBooked={() => setRefreshTick((prev) => prev + 1)}
        />

        {/* Guest My Bookings Modal */}
        <MyBookingsModal
          open={myBookingsOpen}
          t={t}
          user={user}
          onClose={() => setMyBookingsOpen(false)}
        />

        {/* Admin Console for 2 Assigned Editors */}
        {isAdmin && (
          <AdminConsoleModal
            open={adminOpen}
            user={user}
            stays={stays}
            tours={tours}
            scooters={scooters}
            activities={activities}
            settings={settings}
            adminSlots={adminSlots}
            onClose={() => setAdminOpen(false)}
            onRefresh={() => setRefreshTick((prev) => prev + 1)}
          />
        )}

        {/* Instant Support Chat Panel (triggered from header next to Book Now) */}
        <SupportChatWidget
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          t={t}
          user={user}
          phoneDisplay={settings.phoneDisplay}
          onSignIn={() => void handleSignIn()}
        />

        {/* Standard inactivity auto sign-out with countdown warning */}
        <IdleSessionGuard
          isSignedIn={Boolean(user)}
          locale={locale}
          onAutoSignOut={handleAutoSignOut}
          onManualSignOut={handleSignOut}
        />
      </div>
  );

  if (MAPS_API_KEY) {
    return (
      <APIProvider
        apiKey={MAPS_API_KEY}
        libraries={['places', 'marker']}
        language={locale}
        region="ID"
      >
        {content}
      </APIProvider>
    );
  }

  return content;
}
