import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ReviewCardData, ReviewProduct } from '@data/reviews';
import type { Dictionary } from '@i18n/types';
import { ReviewCard } from '@components/ReviewCard';

interface Props {
  reviews: ReviewCardData[];
  products: ReviewProduct[];
  t: Dictionary['reviews'];
  /** Heading block, next to the arrows. */
  heading: ReactNode;
  /** Product filter, between the heading and the cards. */
  filter?: ReactNode;
  /** Cards link to their product: home page. */
  linkProducts?: boolean;
}

const arrowClass =
  'flex size-12 items-center justify-center rounded-full border text-[20px] transition-colors cursor-pointer border-navy bg-navy text-paper aria-disabled:cursor-default aria-disabled:border-wheat aria-disabled:bg-paper aria-disabled:text-mist';

/** Cards in a row: swipe on phones, arrows from `sm` up. Remount it (key) to start from the first card. */
export const ReviewList = ({ reviews, products, t, heading, filter, linkProducts = false }: Props) => {
  const track = useRef<HTMLDivElement>(null);
  // Server render: the desktop row of 3; measured after hydration.
  const [view, setView] = useState({ first: 0, size: Math.min(3, reviews.length) });

  const measure = () => {
    const el = track.current;
    const cards = el?.querySelectorAll('li');
    if (!el || !cards?.length) return null;
    const step = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : el.clientWidth;
    const size = Math.min(cards.length, Math.max(1, Math.round(el.clientWidth / step)));
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    const first = atEnd ? cards.length - size : Math.min(cards.length - size, Math.round(el.scrollLeft / step));
    return { first, size, step };
  };

  const update = () => {
    const now = measure();
    if (now) setView((v) => (v.first === now.first && v.size === now.size ? v : { first: now.first, size: now.size }));
  };

  useEffect(() => {
    update();
    const observer = new ResizeObserver(update);
    observer.observe(track.current!);
    return () => observer.disconnect();
  }, []);

  const go = (direction: 1 | -1) => {
    const now = measure();
    // Smooth or instant: `scroll-smooth` below, off with reduced motion.
    if (now) track.current!.scrollTo({ left: (now.first + direction * now.size) * now.step });
  };

  const total = reviews.length;
  const { first, size } = view;
  const range = size > 1 ? `${first + 1}–${first + size}` : `${first + 1}`;
  const counter = t.counter.replace('{range}', range).replace('{total}', String(total));
  const canScroll = total > size;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-5">
        {heading}
        {/* aria-disabled, not disabled: the focus stays on the arrow at the end of the list. */}
        {canScroll && (
          <div className="flex items-center gap-3 max-sm:hidden">
            <span
              aria-live="polite"
              data-testid="reviews-counter"
              className="mr-1 text-[14px] font-semibold text-muted"
            >
              {counter}
            </span>
            <button
              type="button"
              aria-label={t.prev}
              aria-disabled={first === 0}
              onClick={() => first > 0 && go(-1)}
              className={arrowClass}
            >
              ←
            </button>
            <button
              type="button"
              aria-label={t.next}
              aria-disabled={first + size >= total}
              onClick={() => first + size < total && go(1)}
              className={arrowClass}
            >
              →
            </button>
          </div>
        )}
      </div>

      {filter}

      {/* Focusable: keyboard users scroll it with the arrow keys. */}
      <div
        ref={track}
        role="region"
        aria-label={t.list}
        tabIndex={0}
        onScroll={update}
        className="-mx-5 snap-x snap-mandatory scroll-px-5 [scrollbar-width:none] overflow-x-auto scroll-smooth px-5 sm:mx-0 sm:scroll-px-0 sm:px-0"
      >
        <ul className="flex gap-3.5 sm:gap-6">
          {reviews.map((r, i) => (
            <li
              key={r.id}
              className="w-[min(300px,84vw)] flex-none snap-start sm:w-[calc((100%-24px)/2)] lg:w-[calc((100%-48px)/3)]"
            >
              <ReviewCard
                review={r}
                product={products.find((p) => p.id === r.product)!}
                index={i}
                t={t}
                linkProduct={linkProducts}
              />
            </li>
          ))}
        </ul>
      </div>

      {canScroll && (
        <div className="flex items-center justify-center gap-1.5 sm:hidden">
          {reviews.map((r, i) => (
            <span
              key={r.id}
              aria-hidden="true"
              className={`h-2 rounded-full transition-[width] ${i === first ? 'w-[22px] bg-navy' : 'w-2 bg-gold/35'}`}
            />
          ))}
          <span data-testid="reviews-counter-mobile" className="ml-1.5 text-[13px] text-muted">
            {counter}
          </span>
        </div>
      )}
    </>
  );
};
