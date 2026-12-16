import { useState } from 'react';
import type { ReviewCardData, ReviewProduct } from '@data/reviews';
import type { Dictionary } from '@i18n/types';
import { cupsWord } from '@i18n/plural';
import { formatAverage, type ProductId, type RatingSummary } from '@lib/reviews';
import { ReviewForm } from '@components/ReviewForm';
import { ReviewList } from '@components/ReviewList';
import { Stars } from '@components/Stars';

interface Props {
  reviews: ReviewCardData[];
  products: ReviewProduct[];
  t: Dictionary['reviews'];
  /** Russian texts on a Kazakh page, until the translation comes. */
  untranslated: boolean;
  whatsappHref: string;
  privacyHref: string;
  closeLabel: string;
  /** Product page only. */
  product?: { id: ProductId; rating: RatingSummary | null; allHref: string };
}

const h2 = 'font-heading text-[clamp(28px,3.6vw,40px)] leading-[1.16] font-medium text-navy';
const navyButton =
  'inline-flex min-h-12 cursor-pointer items-center rounded-full bg-navy px-[22px] text-[14px] font-bold text-cream';

/** Reviews on the home page (filter, all products) and on a product page (up to 3, or an invitation). */
export const Reviews = ({ reviews, products, t, untranslated, product, ...form }: Props) => {
  const [filter, setFilter] = useState<ProductId | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const shown = filter ? reviews.filter((r) => r.product === filter) : reviews;
  // Only products that have reviews: a chip never leads to an empty list.
  const chips = products.filter((p) => reviews.some((r) => r.product === p.id));
  const openForm = () => setFormOpen(true);

  return (
    <section
      id="reviews"
      data-testid="reviews"
      lang={untranslated ? 'ru' : undefined}
      data-awaiting-translation={untranslated || undefined}
      className={`scroll-mt-20 ${product ? 'bg-cream' : 'bg-linear-180 from-cream to-linen'}`}
    >
      <div className="container flex flex-col gap-[clamp(22px,2.6vw,32px)] py-[clamp(48px,6vw,88px)]">
        {product && reviews.length > 0 && (
          <>
            <ReviewList
              reviews={reviews}
              products={products}
              t={t}
              heading={
                <div>
                  <h2 className={h2}>{t.about[product.id]}</h2>
                  {product.rating && (
                    <div
                      data-testid="product-rating"
                      className="mt-2.5 flex items-center gap-2.5 text-[14px] text-muted"
                    >
                      <Stars
                        value={product.rating.average}
                        label={`${t.average}: ${t.outOf.replace('{n}', formatAverage(product.rating.average))}`}
                        className="size-4"
                      />
                      <span>
                        <strong className="text-navy">{formatAverage(product.rating.average)}</strong> ·{' '}
                        {product.rating.count} {cupsWord(product.rating.count, t.count)}
                      </span>
                    </div>
                  )}
                </div>
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <button type="button" onClick={openForm} className={navyButton}>
                {t.leave}
              </button>
              <a
                href={product.allHref}
                className="inline-flex min-h-11 items-center text-[14px] font-semibold text-gold-ink"
              >
                {t.allOnHome} →
              </a>
            </div>
          </>
        )}

        {product && reviews.length === 0 && (
          <div
            data-testid="reviews-empty"
            className="flex flex-wrap items-center justify-between gap-5 rounded-[22px] border border-dashed border-gold bg-paper px-6 py-7"
          >
            <div>
              <h2 className="font-heading text-[22px] leading-[1.3] font-medium text-navy">{t.none[product.id]}</h2>
              <p className="mt-2 text-[15px] leading-[1.55] text-lead">{t.noneLead}</p>
            </div>
            <button type="button" onClick={openForm} className={navyButton}>
              {t.noneButton}
            </button>
          </div>
        )}

        {!product && reviews.length > 0 && (
          <ReviewList
            key={filter}
            linkProducts
            reviews={shown}
            products={products}
            t={t}
            heading={
              <div className="max-w-[640px]">
                <div className="text-[11.5px] font-bold tracking-[.16em] text-gold-ink">{t.kicker}</div>
                <h2 className={`mt-3 ${h2}`}>
                  {t.titleA} <em className="text-gold-deep">{t.titleB}</em>
                </h2>
                <p className="mt-3 text-[16px] leading-[1.6] text-lead">{t.lead}</p>
              </div>
            }
            filter={
              chips.length > 1 && (
                <div
                  role="group"
                  aria-label={t.filter}
                  className="-mx-5 flex [scrollbar-width:none] gap-2 overflow-x-auto px-5 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
                >
                  {[{ id: null, shortName: t.all }, ...chips].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      aria-pressed={filter === chip.id}
                      onClick={() => setFilter(chip.id)}
                      className="h-11 flex-none cursor-pointer rounded-full border border-gold/35 bg-paper px-[18px] text-[14px] font-semibold text-navy aria-pressed:border-navy aria-pressed:bg-navy aria-pressed:text-paper"
                    >
                      {chip.shortName}
                    </button>
                  ))}
                </div>
              )
            }
          />
        )}

        {!product && (
          <div className="flex flex-wrap items-center justify-between gap-5 rounded-[22px] bg-navy px-[clamp(22px,2.6vw,32px)] py-[26px]">
            <div>
              <h2 className="font-heading text-[clamp(22px,2vw,24px)] leading-[1.25] text-cream">{t.ctaTitle}</h2>
              <p className="mt-1.5 text-[15px] leading-[1.5] text-milk/80">{t.ctaLead}</p>
            </div>
            <button
              type="button"
              onClick={openForm}
              className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2.5 rounded-full bg-honey px-[26px] text-[15px] font-bold text-navy max-sm:w-full"
            >
              {t.leave} <span aria-hidden="true">→</span>
            </button>
          </div>
        )}
      </div>

      <ReviewForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        products={products}
        initialProduct={product?.id ?? filter ?? undefined}
        t={t}
        {...form}
      />
    </section>
  );
};
