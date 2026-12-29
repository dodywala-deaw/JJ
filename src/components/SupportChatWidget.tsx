import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { SupportMessage } from '../types/hostel';
import type { TranslationDict } from '../data/translations';

interface SupportChatWidgetProps {
  t: TranslationDict;
  user: User | null;
  phoneDisplay: string;
  onSignIn: () => void;
}

interface LocalReply {
  id: string;
  role: 'guest' | 'desk';
  text: string;
}

export function SupportChatWidget({ t, user, phoneDisplay, onSignIn }: SupportChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [localReplies, setLocalReplies] = useState<LocalReply[]>([]);
  const [liveMessages, setLiveMessages] = useState<SupportMessage[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const uid = user?.uid;

  useEffect(() => {
    if (!open || !uid) return;
    const path = `supportThreads/${uid}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(40));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SupportMessage, 'id'>),
        }));
        setLiveMessages(rows);
      },
      (err) => {
        // Thread may not exist until guest sends first message
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.includes('permission')) {
          handleFirestoreError(err, OperationType.LIST, path);
        }
      }
    );
    return unsubscribe;
  }, [open, uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [localReplies, liveMessages, open]);

  const handleFaqClick = (q: string, a: string) => {
    setLocalReplies((prev) => [
      ...prev,
      { id: `q-${Date.now()}`, role: 'guest', text: q },
      { id: `a-${Date.now() + 1}`, role: 'desk', text: a },
    ]);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const cleanText = draft.trim().slice(0, 800);
    if (!cleanText) return;

    if (!user) {
      const lower = cleanText.toLowerCase();
      const matched =
        t.chat.faqs.find(
          (f) =>
            (lower.includes('check') && f.q.toLowerCase().includes('check')) ||
            (lower.includes('airport') && f.q.toLowerCase().includes('airport')) ||
            (lower.includes('scooter') && f.q.toLowerCase().includes('scooter')) ||
            (lower.includes('age') && f.q.toLowerCase().includes('age'))
        )?.a ||
        'Thanks for reaching out! Sign in with Google below so our Ubud desk can reply directly to your personal chat thread.';
      setLocalReplies((prev) => [
        ...prev,
        { id: `g-${Date.now()}`, role: 'guest', text: cleanText },
        { id: `d-${Date.now() + 1}`, role: 'desk', text: matched },
      ]);
      setDraft('');
      return;
    }

    setSending(true);
    try {
      const threadRef = doc(db, 'supportThreads', user.uid);
      await setDoc(
        threadRef,
        {
          userId: user.uid,
          guestName: (user.displayName || 'Guest').slice(0, 120),
          guestEmail: (user.email || 'guest@joyfuljourneys.id').slice(0, 160),
          lastMessage: cleanText.slice(0, 400),
          status: 'open',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await addDoc(collection(db, 'supportThreads', user.uid, 'messages'), {
        senderId: user.uid,
        senderName: (user.displayName || 'Guest').slice(0, 100),
        senderRole: 'guest',
        text: cleanText,
        createdAt: serverTimestamp(),
      });
      setDraft('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `supportThreads/${user.uid}/messages`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-40">
      {open ? (
        <div
          role="dialog"
          aria-label={t.chat.title}
          className="w-[calc(100vw-2rem)] sm:w-[360px] h-[470px] max-h-[75vh] bg-white border border-[#DCE4DE] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="bg-[#14532D] text-white px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold leading-tight">{t.chat.title}</h3>
              <p className="text-xs text-[#DCE8DF]">{t.chat.subtitle}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <a
                href={`https://wa.me/${phoneDisplay.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-medium text-white hover:bg-white/25 transition-colors whitespace-nowrap"
              >
                WhatsApp
              </a>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F5F7F4]">
            <div className="bg-white border border-[#DCE4DE] rounded-xl px-3.5 py-2.5 text-xs text-[#14231B] leading-relaxed">
              {t.chat.greeting}
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-[#4A5E52]">{t.chat.quickTitle}</p>
              <div className="flex flex-wrap gap-1.5">
                {t.chat.faqs.map((item) => (
                  <button
                    key={item.q}
                    type="button"
                    onClick={() => handleFaqClick(item.q, item.a)}
                    className="px-2.5 py-1.5 rounded-md bg-white border border-[#DCE4DE] text-xs text-[#14532D] hover:bg-[#E5EFE8] transition-colors text-left"
                  >
                    {item.q}
                  </button>
                ))}
              </div>
            </div>

            {localReplies.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'guest' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] px-3 py-2 rounded-xl text-xs leading-relaxed ${
                    m.role === 'guest'
                      ? 'bg-[#14532D] text-white'
                      : 'bg-white border border-[#DCE4DE] text-[#14231B]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {liveMessages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.senderRole === 'guest' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] px-3 py-2 rounded-xl text-xs leading-relaxed ${
                    m.senderRole === 'guest'
                      ? 'bg-[#14532D] text-white'
                      : 'bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#78350F]'
                  }`}
                >
                  {m.senderRole === 'admin' && (
                    <span className="block text-[10px] font-semibold mb-0.5">{m.senderName}</span>
                  )}
                  {m.text}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {!user && (
            <div className="px-4 py-2 bg-[#FFFBEB] border-t border-[#FDE68A] flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#92400E] leading-tight">{t.chat.signInLive}</span>
              <button
                type="button"
                onClick={onSignIn}
                className="px-2.5 py-1 rounded bg-[#D97706] text-white text-[11px] font-semibold whitespace-nowrap shrink-0"
              >
                {t.nav.signIn}
              </button>
            </div>
          )}

          <form onSubmit={handleSend} className="p-3 bg-white border-t border-[#DCE4DE] flex gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={800}
              placeholder={t.chat.placeholder}
              className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#DCE4DE] text-xs focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label={t.chat.send}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#14532D] text-white hover:bg-[#166534] disabled:opacity-40 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t.chat.openLabel}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#14532D] text-white text-sm font-medium shadow-lg hover:bg-[#166534] transition-colors min-h-[44px]"
        >
          <MessageCircle className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
          <span className="whitespace-nowrap">{t.chat.openLabel}</span>
        </button>
      )}
    </div>
  );
}
