import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, LogOut } from 'lucide-react';
import type { Locale } from '../types/hostel';

const STORAGE_KEY = 'jj_last_activity';
const ACTIVITY_THROTTLE_MS = 5000;

export const DEFAULT_IDLE_TIMEOUT_MS = 6 * 60 * 1000; // 5 minutes inactive + 1-minute countdown
export const DEFAULT_WARNING_DURATION_MS = 1 * 60 * 1000; // 1-minute warning

export interface IdleCopy {
  title: string;
  body: string;
  countdownLabel: string;
  staySignedIn: string;
  signOutNow: string;
  loggedOutNotice: string;
  signInAgain: string;
  dismiss: string;
}

export const IDLE_COPY: Record<Locale, IdleCopy> = {
  en: {
    title: 'Still there?',
    body: 'You have been inactive for a while. For your security, you will be signed out automatically soon.',
    countdownLabel: 'Signing out in',
    staySignedIn: 'Stay signed in',
    signOutNow: 'Sign out now',
    loggedOutNotice: 'You were automatically signed out due to inactivity.',
    signInAgain: 'Sign in again',
    dismiss: 'Dismiss',
  },
  id: {
    title: 'Masih di sini?',
    body: 'Anda tidak aktif beberapa saat. Demi keamanan, akun Anda akan keluar secara otomatis sebentar lagi.',
    countdownLabel: 'Keluar otomatis dalam',
    staySignedIn: 'Tetap masuk',
    signOutNow: 'Keluar sekarang',
    loggedOutNotice: 'Anda telah keluar secara otomatis karena tidak ada aktivitas.',
    signInAgain: 'Masuk kembali',
    dismiss: 'Tutup',
  },
  es: {
    title: '¿Sigues ahí?',
    body: 'Has estado inactivo por un tiempo. Por tu seguridad, cerraremos tu sesión automáticamente pronto.',
    countdownLabel: 'Cerrando sesión en',
    staySignedIn: 'Seguir conectado',
    signOutNow: 'Cerrar sesión ahora',
    loggedOutNotice: 'Se cerró tu sesión automáticamente por inactividad.',
    signInAgain: 'Iniciar sesión de nuevo',
    dismiss: 'Cerrar',
  },
  fr: {
    title: 'Toujours là ?',
    body: 'Vous êtes inactif depuis un moment. Pour votre sécurité, vous serez bientôt déconnecté automatiquement.',
    countdownLabel: 'Déconnexion dans',
    staySignedIn: 'Rester connecté',
    signOutNow: 'Se déconnecter',
    loggedOutNotice: 'Vous avez été déconnecté automatiquement suite à une période d’inactivité.',
    signInAgain: 'Se reconnecter',
    dismiss: 'Fermer',
  },
  de: {
    title: 'Noch da?',
    body: 'Du warst eine Weile inaktiv. Zu deiner Sicherheit wirst du in Kürze automatisch abgemeldet.',
    countdownLabel: 'Abmeldung in',
    staySignedIn: 'Angemeldet bleiben',
    signOutNow: 'Jetzt abmelden',
    loggedOutNotice: 'Du wurdest aufgrund von Inaktivität automatisch abgemeldet.',
    signInAgain: 'Erneut anmelden',
    dismiss: 'Schließen',
  },
  nl: {
    title: 'Ben je er nog?',
    body: 'Je bent een tijdje inactief geweest. Voor je veiligheid word je binnenkort automatisch uitgelogd.',
    countdownLabel: 'Uitloggen over',
    staySignedIn: 'Ingelogd blijven',
    signOutNow: 'Nu uitloggen',
    loggedOutNotice: 'Je bent automatisch uitgelogd vanwege inactiviteit.',
    signInAgain: 'Opnieuw inloggen',
    dismiss: 'Sluiten',
  },
  ja: {
    title: 'まだ操作されていますか？',
    body: 'しばらく操作がありません。セキュリティ保護のため、まもなく自動的にログアウトされます。',
    countdownLabel: '自動ログアウトまで',
    staySignedIn: 'ログインを続ける',
    signOutNow: '今すぐログアウト',
    loggedOutNotice: '一定時間操作がなかったため、自動的にログアウトされました。',
    signInAgain: 'もう一度ログイン',
    dismiss: '閉じる',
  },
  ko: {
    title: '계속 이용 중이신가요?',
    body: '잠시 동안 활동이 없었습니다. 보안을 위해 곧 자동으로 로그아웃됩니다.',
    countdownLabel: '자동 로그아웃까지',
    staySignedIn: '로그인 유지',
    signOutNow: '지금 로그아웃',
    loggedOutNotice: '일정 시간 활동이 없어 자동으로 로그아웃되었습니다.',
    signInAgain: '다시 로그인',
    dismiss: '닫기',
  },
  zh: {
    title: '您还在吗？',
    body: '您已有一段时间没有操作。为了账户安全，系统即将自动退出登录。',
    countdownLabel: '距离自动退出还有',
    staySignedIn: '保持登录',
    signOutNow: '立即退出',
    loggedOutNotice: '由于长时间未操作，您已自动退出登录。',
    signInAgain: '重新登录',
    dismiss: '关闭',
  },
};

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface IdleSessionGuardProps {
  isSignedIn: boolean;
  locale: Locale;
  onAutoSignOut: () => Promise<void> | void;
  onManualSignOut: () => Promise<void> | void;
  idleTimeoutMs?: number;
  warningDurationMs?: number;
}

export function IdleSessionGuard({
  isSignedIn,
  locale,
  onAutoSignOut,
  onManualSignOut,
  idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS,
  warningDurationMs = DEFAULT_WARNING_DURATION_MS,
}: IdleSessionGuardProps) {
  const copy = IDLE_COPY[locale];
  const [showWarning, setShowWarning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(Math.ceil(warningDurationMs / 1000));

  const lastActivityRef = useRef<number>(Date.now());
  const showWarningRef = useRef(false);
  const loggingOutRef = useRef(false);
  const stayButtonRef = useRef<HTMLButtonElement | null>(null);
  const onAutoSignOutRef = useRef(onAutoSignOut);

  useEffect(() => {
    onAutoSignOutRef.current = onAutoSignOut;
  }, [onAutoSignOut]);

  useEffect(() => {
    showWarningRef.current = showWarning;
    if (showWarning) {
      stayButtonRef.current?.focus();
    }
  }, [showWarning]);

  const writeSharedActivity = useCallback((timestamp: number) => {
    try {
      localStorage.setItem(STORAGE_KEY, String(timestamp));
    } catch {
      // ignore storage quota/privacy errors
    }
  }, []);

  const resetActivity = useCallback(
    (force = false) => {
      if (!force && showWarningRef.current) return;
      const now = Date.now();
      if (!force && now - lastActivityRef.current < ACTIVITY_THROTTLE_MS) return;
      lastActivityRef.current = now;
      writeSharedActivity(now);
      if (showWarningRef.current) {
        setShowWarning(false);
        showWarningRef.current = false;
      }
      setRemainingSeconds(Math.ceil(warningDurationMs / 1000));
    },
    [warningDurationMs, writeSharedActivity]
  );

  useEffect(() => {
    if (!isSignedIn) {
      setShowWarning(false);
      showWarningRef.current = false;
      loggingOutRef.current = false;
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      return;
    }

    const start = Date.now();
    lastActivityRef.current = start;
    loggingOutRef.current = false;
    setShowWarning(false);
    showWarningRef.current = false;
    writeSharedActivity(start);

    const warnAtMs = Math.max(0, idleTimeoutMs - warningDurationMs);

    const evaluateIdle = () => {
      if (loggingOutRef.current) return;
      const elapsed = Date.now() - lastActivityRef.current;

      if (elapsed >= idleTimeoutMs) {
        loggingOutRef.current = true;
        setShowWarning(false);
        showWarningRef.current = false;
        void onAutoSignOutRef.current();
        return;
      }

      if (elapsed >= warnAtMs) {
        const secsLeft = Math.max(1, Math.ceil((idleTimeoutMs - elapsed) / 1000));
        setRemainingSeconds(secsLeft);
        if (!showWarningRef.current) {
          setShowWarning(true);
          showWarningRef.current = true;
        }
      } else if (showWarningRef.current) {
        setShowWarning(false);
        showWarningRef.current = false;
      }
    };

    const handleActivity = () => resetActivity(false);

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      const remoteTs = Number(e.newValue);
      if (!Number.isFinite(remoteTs) || remoteTs <= lastActivityRef.current) return;
      lastActivityRef.current = remoteTs;
      evaluateIdle();
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        evaluateIdle();
      }
    };

    const activityEvents: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'wheel',
      'touchstart',
      'scroll',
      'mousemove',
    ];

    activityEvents.forEach((evt) => {
      window.addEventListener(evt, handleActivity, { passive: true });
    });
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const timer = window.setInterval(evaluateIdle, 1000);

    return () => {
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, handleActivity);
      });
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(timer);
    };
  }, [idleTimeoutMs, isSignedIn, resetActivity, warningDurationMs, writeSharedActivity]);

  if (!isSignedIn || !showWarning) {
    return null;
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="idle-logout-title"
      aria-describedby="idle-logout-desc"
      className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#DCE4DE] shadow-2xl p-6">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="idle-logout-title"
              className="font-display text-xl font-semibold text-[#14231B]"
            >
              {copy.title}
            </h2>
            <p id="idle-logout-desc" className="mt-1 text-sm text-[#4A5E52] leading-relaxed">
              {copy.body}
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl bg-[#F5F7F4] border border-[#DCE4DE] px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#4A5E52]">{copy.countdownLabel}</span>
          <span className="font-display text-2xl font-semibold text-[#B45309] tabular-nums">
            {formatCountdown(remainingSeconds)}
          </span>
        </div>

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={() => {
              loggingOutRef.current = true;
              setShowWarning(false);
              showWarningRef.current = false;
              void onManualSignOut();
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#DCE4DE] bg-white text-[#14231B] text-sm font-medium hover:border-[#14532D] transition-colors min-h-[42px]"
          >
            <LogOut className="w-4 h-4 text-[#4A5E52]" aria-hidden="true" />
            {copy.signOutNow}
          </button>
          <button
            ref={stayButtonRef}
            type="button"
            onClick={() => resetActivity(true)}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors min-h-[42px]"
          >
            {copy.staySignedIn}
          </button>
        </div>
      </div>
    </div>
  );
}
