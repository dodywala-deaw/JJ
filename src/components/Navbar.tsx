import { useState } from 'react';
import { Menu, MessageCircle, X } from 'lucide-react';
import type { Locale } from '../types/hostel';
import { LOCALE_OPTIONS, type TranslationDict } from '../data/translations';

interface NavbarProps {
  t: TranslationDict;
  locale: Locale;
  onLocaleChange: (loc: Locale) => void;
  onBookNow: () => void;
  chatOpen: boolean;
  onToggleChat: () => void;
  isSignedIn: boolean;
  isAdmin: boolean;
  onSignIn: () => void;
  onOpenMyBookings: () => void;
  onOpenAdmin: () => void;
  onSignOut: () => void;
}

export function Navbar({
  t,
  locale,
  onLocaleChange,
  onBookNow,
  chatOpen,
  onToggleChat,
  isSignedIn,
  isAdmin,
  onSignIn,
  onOpenMyBookings,
  onOpenAdmin,
  onSignOut,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinks = [
    { href: '#stays', label: t.nav.stays },
    { href: '#tours', label: t.nav.tours },
    { href: '#scooters', label: t.nav.scooters },
    { href: '#map', label: t.nav.map },
    { href: '#reviews', label: t.nav.reviews },
  ];

  return (
    <header className="sticky top-0 z-40 h-16 bg-[#F5F7F4]/95 backdrop-blur-md border-b border-[#DCE4DE]">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#top"
          className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#14532D] whitespace-nowrap shrink-0"
        >
          JoyfulJourneys
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#364A3E]"
        >
          {navLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="hover:text-[#14532D] hover:underline underline-offset-4 decoration-[#D97706] transition-colors whitespace-nowrap shrink-0"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Chat support + 1 primary action (+ mobile menu trigger on small screens) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleChat}
            aria-label={t.chat.openLabel}
            aria-expanded={chatOpen}
            className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              chatOpen
                ? 'border-[#14532D] bg-[#E5EFE8] text-[#14532D]'
                : 'border-[#DCE4DE] bg-white text-[#14532D] hover:border-[#14532D] hover:bg-[#F2F7F4]'
            }`}
          >
            <MessageCircle className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{t.chat.openLabel}</span>
          </button>
          <button
            type="button"
            onClick={onBookNow}
            className="px-4 sm:px-5 py-2 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            {t.nav.bookNow}
          </button>
          <button
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#DCE4DE] bg-white text-[#14532D]"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {menuOpen && (
        <div className="md:hidden bg-white border-b border-[#DCE4DE] px-4 py-5 shadow-sm">
          <nav className="flex flex-col gap-1 mb-4">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="py-2.5 px-2 text-base font-medium text-[#14231B] hover:text-[#14532D] rounded-lg"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="border-t border-[#DCE4DE] pt-4 flex flex-wrap gap-1.5 mb-4">
            {LOCALE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => {
                  onLocaleChange(opt.code);
                  setMenuOpen(false);
                }}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                  locale === opt.code
                    ? 'bg-[#14532D] text-white'
                    : 'bg-[#F2F7F4] text-[#364A3E]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="border-t border-[#DCE4DE] pt-4 flex flex-wrap gap-2">
            {isSignedIn ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onOpenMyBookings();
                    setMenuOpen(false);
                  }}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-[#DCE4DE] text-[#14532D]"
                >
                  {t.nav.myBookings}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAdmin();
                      setMenuOpen(false);
                    }}
                    className="px-4 py-2 text-sm font-medium rounded-lg bg-[#FEF3C7] text-[#92400E]"
                  >
                    {t.nav.admin}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSignOut();
                    setMenuOpen(false);
                  }}
                  className="px-4 py-2 text-sm font-medium text-[#4A5E52]"
                >
                  {t.nav.signOut}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onSignIn();
                  setMenuOpen(false);
                }}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-[#14532D] text-[#14532D]"
              >
                {t.nav.signIn}
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
