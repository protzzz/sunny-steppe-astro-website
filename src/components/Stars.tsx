import { MAX_RATING } from '@lib/reviews';

const STAR = 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z';

export const Star = ({ filled, className }: { filled: boolean; className: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={`${className} ${filled ? 'fill-gold' : 'fill-wheat'}`}>
    <path d={STAR} />
  </svg>
);

interface Props {
  value: number;
  /** "Оценка: 4 из 5" */
  label: string;
  className?: string;
}

export const Stars = ({ value, label, className = 'size-[18px]' }: Props) => (
  <div role="img" aria-label={label} className="flex gap-[3px]">
    {Array.from({ length: MAX_RATING }, (_, i) => (
      <Star key={i} filled={i < Math.round(value)} className={className} />
    ))}
  </div>
);
