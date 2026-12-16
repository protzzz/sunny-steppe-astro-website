import { useId, useState } from 'react';
import type { ReviewCardData, ReviewProduct } from '@data/reviews';
import type { Dictionary } from '@i18n/types';
import { FOLD_AFTER } from '@lib/reviews';
import { Stars } from '@components/Stars';

interface Props {
  review: ReviewCardData;
  product: ReviewProduct;
  /** Position in the list, for the avatar colour. */
  index: number;
  t: Dictionary['reviews'];
  /** Link to the product; off on its own page. */
  linkProduct: boolean;
}

const purchaseClass = 'flex items-center gap-2.5 rounded-[12px] bg-linen px-3 py-1.5';
const avatarClasses = ['bg-navy text-cream', 'bg-gold-ink text-paper', 'bg-coffee text-froth'];

export const ReviewCard = ({ review: r, product, index, t, linkProduct }: Props) => {
  const [open, setOpen] = useState(false);
  const textId = useId();
  const long = r.text.length > FOLD_AFTER;

  const purchase = (
    <>
      <img src={product.img} alt="" loading="lazy" className="h-[34px] w-[34px] flex-none object-contain" />
      <span className="text-[13px] text-earth">
        {t.purchase} <strong className="text-navy">{product.name}</strong>
      </span>
    </>
  );

  return (
    <article
      data-review={r.id}
      data-review-sample={r.sample || undefined}
      className="flex h-full flex-col gap-4 rounded-[22px] border border-wheat bg-paper p-6"
    >
      <div className="flex min-h-[26px] items-center justify-between gap-2.5">
        <Stars value={r.rating} label={`${t.rating}: ${t.outOf.replace('{n}', String(r.rating))}`} />
        {r.sample && (
          <span className="rounded-full border border-dashed border-gold px-2.5 py-[3px] text-[11px] font-bold tracking-[.08em] text-gold-ink uppercase">
            {t.sample}
          </span>
        )}
      </div>

      {/* data-verbatim: the author's own words, in any language (scripts/check-build.mjs). */}
      <div className="flex-1">
        <p
          id={textId}
          data-verbatim
          lang={r.lang === 'kz' ? 'kk' : 'ru'}
          className={`m-0 font-heading text-[19px] leading-[1.45] wrap-anywhere text-navy lg:text-[20px] ${
            long && !open ? 'line-clamp-5' : ''
          }`}
        >
          «{r.text}»
        </p>
        {long && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={textId}
            onClick={() => setOpen(!open)}
            className="mt-1 min-h-11 cursor-pointer text-[14px] font-bold text-gold-ink"
          >
            {open ? `${t.less} ↑` : `${t.more} ↓`}
          </button>
        )}
      </div>

      <div className="flex items-center gap-3 border-t border-wheat pt-3.5">
        <div
          data-verbatim
          aria-hidden="true"
          className={`flex size-11 flex-none items-center justify-center rounded-full font-heading text-[18px] ${avatarClasses[index % avatarClasses.length]}`}
        >
          {[...r.name][0]}
        </div>
        <div className="min-w-0 wrap-anywhere">
          <div data-verbatim className="text-[15px] font-bold text-navy">
            {r.name}
          </div>
          <div className="text-[13px] text-muted">
            {r.city && <span data-verbatim>{r.city} · </span>}
            {r.url ? (
              <a
                href={r.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-block py-1 text-gold-ink underline underline-offset-2"
              >
                {r.meta}
              </a>
            ) : (
              r.meta
            )}
          </div>
        </div>
      </div>

      {linkProduct ? (
        <a href={product.href} className={`min-h-11 transition-colors hover:bg-wheat ${purchaseClass}`}>
          {purchase}
          <span aria-hidden="true" className="ml-auto text-[14px] font-bold text-gold-ink">
            →
          </span>
        </a>
      ) : (
        <div className={purchaseClass}>{purchase}</div>
      )}
    </article>
  );
};
