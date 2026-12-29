import { useState, type FormEvent } from 'react';
import { Star } from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Review } from '../types/hostel';
import type { TranslationDict } from '../data/translations';

interface ReviewSectionProps {
  t: TranslationDict;
  reviews: Review[];
  user: User | null;
  onSignIn: () => void;
  onReviewAdded: (rev: Review) => void;
}

export function ReviewSection({
  t,
  reviews,
  user,
  onSignIn,
  onReviewAdded,
}: ReviewSectionProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [origin, setOrigin] = useState('');
  const [travelerType, setTravelerType] = useState('Solo traveler');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const avgRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 5;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanOrigin = origin.trim().slice(0, 80);
    const cleanType = travelerType.trim().slice(0, 60);
    const cleanComment = comment.trim().slice(0, 600);
    if (cleanComment.length < 6 || cleanOrigin.length < 2) return;

    setSubmitting(true);
    try {
      const payload = {
        userId: user.uid,
        authorName: (user.displayName || 'Traveler').slice(0, 100),
        origin: cleanOrigin,
        travelerType: cleanType,
        rating: Math.max(1, Math.min(5, rating)),
        comment: cleanComment,
        createdAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'reviews'), payload);
      onReviewAdded({
        id: ref.id,
        userId: payload.userId,
        authorName: payload.authorName,
        origin: payload.origin,
        travelerType: payload.travelerType,
        rating: payload.rating,
        comment: payload.comment,
      });
      setOrigin('');
      setComment('');
      setRating(5);
      setFormOpen(false);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 4000);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reviews');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="reviews" className="py-16 sm:py-24 bg-white border-t border-[#DCE4DE]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#14231B] mb-3">
              {t.reviews.heading}
            </h2>
            <p className="text-base text-[#4A5E52] leading-relaxed">{t.reviews.lead}</p>
          </div>
          <div className="flex items-center gap-5 shrink-0">
            <div className="text-right">
              <div className="font-display text-3xl font-semibold text-[#14532D] tabular-nums">
                {avgRating.toFixed(1)}
              </div>
              <div className="text-xs text-[#4A5E52] tabular-nums">{reviews.length} reviews</div>
            </div>
            {user ? (
              <button
                type="button"
                onClick={() => setFormOpen((prev) => !prev)}
                className="px-4 py-2.5 rounded-lg border border-[#14532D] text-[#14532D] text-sm font-medium hover:bg-[#F2F7F4] transition-colors whitespace-nowrap"
              >
                {t.reviews.writeReview}
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2.5 rounded-lg border border-[#14532D] text-[#14532D] text-sm font-medium hover:bg-[#F2F7F4] transition-colors whitespace-nowrap"
              >
                {t.reviews.signInToReview}
              </button>
            )}
          </div>
        </div>

        {savedNotice && (
          <p className="mb-6 text-sm font-medium text-[#15803D]">{t.reviews.saved}</p>
        )}

        {formOpen && user && (
          <form
            onSubmit={handleSubmit}
            className="mb-12 p-6 bg-[#F5F7F4] border border-[#DCE4DE] rounded-xl grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            <div>
              <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                {t.reviews.originLabel}
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="Melbourne, Australia"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DCE4DE] bg-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                {t.reviews.typeLabel}
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={travelerType}
                onChange={(e) => setTravelerType(e.target.value)}
                placeholder="Family / Solo / Couple"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DCE4DE] bg-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                {t.reviews.ratingLabel}
              </label>
              <div className="flex items-center gap-1 pt-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${star} stars`}
                    onClick={() => setRating(star)}
                    className="p-1"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= rating ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#CBD5CE]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-[#364A3E] mb-1.5">
                {t.reviews.commentLabel}
              </label>
              <textarea
                rows={3}
                required
                minLength={6}
                maxLength={600}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DCE4DE] bg-white text-sm"
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-3 justify-end">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#4A5E52]"
              >
                {t.reviews.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-50"
              >
                {submitting ? '...' : t.reviews.submit}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {reviews.map((rev) => (
            <article
              key={rev.id}
              className="py-6 border-b border-[#DCE4DE] flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-0.5 mb-3" aria-label={`${rev.rating} out of 5`}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`w-4 h-4 ${
                        i < rev.rating ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#DCE4DE]'
                      }`}
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <p className="text-[15px] text-[#14231B] leading-relaxed">{rev.comment}</p>
              </div>
              <div className="text-xs text-[#4A5E52]">
                <span className="font-semibold text-[#14231B]">{rev.authorName}</span>
                <span aria-hidden="true"> · </span>
                <span>{rev.origin}</span>
                <span aria-hidden="true"> · </span>
                <span>{rev.travelerType}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
