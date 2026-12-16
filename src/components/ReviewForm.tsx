import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ReviewProduct } from '@data/reviews';
import type { Dictionary } from '@i18n/types';
import {
  LIMITS,
  MAX_RATING,
  buildMessage,
  emptyDraft,
  missingFields,
  toggleProduct,
  whatsappUrl,
  type ProductId,
  type RequiredField,
  type ReviewDraft,
} from '@lib/reviews';
import { Star } from '@components/Stars';

interface Props {
  open: boolean;
  onClose: () => void;
  products: ReviewProduct[];
  /** Product page or the chosen filter. */
  initialProduct?: ProductId;
  t: Dictionary['reviews'];
  whatsappHref: string;
  privacyHref: string;
  closeLabel: string;
}

const legendClass = 'mb-2 text-[14px] font-bold text-navy';
// 16px on phones: iOS zooms the page into smaller inputs.
const inputClass =
  'w-full rounded-[12px] border border-gold/35 bg-cream px-3.5 text-[16px] font-medium text-ink placeholder:text-subtle aria-invalid:border-rose sm:text-[15px]';
const focusRing = 'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold';
const goldButton =
  'flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-honey px-6 text-[16px] font-bold text-navy';

interface OpinionCardProps {
  product: ReviewProduct;
  opinion: ReviewDraft['opinions'][ProductId];
  onChange: (key: 'rating' | 'text', value: number | string) => void;
  t: Dictionary['reviews'];
  invalid: (field: RequiredField) => object;
  error: (field: RequiredField) => ReactNode;
}

/** Stars and text for one of the chosen products. */
const OpinionCard = ({ product, opinion, onChange, t, invalid, error }: OpinionCardProps) => {
  const f = t.form;
  const rating = `rating-${product.id}` as const;
  const text = `text-${product.id}` as const;
  return (
    <div
      role="group"
      aria-label={product.shortName}
      className="flex flex-col gap-2.5 rounded-[18px] border border-gold/35 bg-linen/50 p-3.5 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2.5 text-[15px] font-bold text-navy">
          <img src={product.img} alt="" className="size-[34px] flex-none object-contain" />
          {product.shortName}
        </div>
        <span
          data-testid="review-rating-word"
          className="min-h-5 text-[14px] leading-5 font-semibold text-gold-ink empty:hidden"
        >
          {f.ratingWords[opinion.rating - 1]}
        </span>
      </div>

      <div>
        <div role="radiogroup" aria-label={f.rating} className="-ml-1.5 flex">
          {Array.from({ length: MAX_RATING }, (_, i) => i + 1).map((n) => (
            <label
              key={n}
              className={`relative flex size-11 cursor-pointer items-center justify-center rounded-[10px] ${focusRing}`}
            >
              <input
                type="radio"
                name={rating}
                value={n}
                aria-label={t.outOf.replace('{n}', String(n))}
                checked={opinion.rating === n}
                onChange={() => onChange('rating', n)}
                {...invalid(rating)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <Star filled={n <= opinion.rating} className="size-8" />
            </label>
          ))}
        </div>
        {error(rating)}
      </div>

      <div>
        <textarea
          name={text}
          aria-label={f.text}
          rows={3}
          maxLength={LIMITS.text}
          placeholder={f.textHint}
          value={opinion.text}
          onChange={(e) => onChange('text', e.target.value)}
          {...invalid(text)}
          className={`block resize-none py-3 leading-[1.5] ${inputClass}`}
        />
        <div data-testid="review-text-count" className="mt-1.5 text-right text-[12px] font-medium text-muted">
          {opinion.text.length} / {LIMITS.text}
        </div>
        {error(text)}
      </div>
    </div>
  );
};

/**
 * "Leave a review" dialog. Nothing is sent to the site: it opens WhatsApp with a ready message.
 * Buttons with window.open, not links: Google Analytics records link URLs, here with the name and the text.
 */
export const ReviewForm = (props: Props) => {
  const { open, onClose, products, initialProduct, t, whatsappHref, privacyHref, closeLabel } = props;
  const f = t.form;
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [errors, setErrors] = useState<RequiredField[]>([]);
  const [step, setStep] = useState<'form' | 'opened' | 'blocked'>('form');

  useEffect(() => {
    if (!open) return;
    // Keep an unfinished draft; only fill in the product.
    setDraft((d) => ({ ...d, products: d.products.length > 0 || !initialProduct ? d.products : [initialProduct] }));
    dialog.current!.showModal();
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = overflow;
    };
  }, [open, initialProduct]);

  useEffect(() => {
    if (step !== 'form') result.current?.focus();
  }, [step]);

  const clearError = (...fields: RequiredField[]) => setErrors((e) => e.filter((field) => !fields.includes(field)));

  const set = <K extends 'name' | 'city' | 'consent'>(key: K, value: ReviewDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    if (key !== 'city') clearError(key);
  };
  const setOpinion = (product: ProductId, key: 'rating' | 'text', value: number | string) => {
    setDraft((d) => ({
      ...d,
      opinions: { ...d.opinions, [product]: { ...d.opinions[product], [key]: value } },
    }));
    clearError(`${key}-${product}`);
  };
  const toggle = (product: ProductId) => {
    setDraft((d) => ({ ...d, products: toggleProduct(d.products, product) }));
    clearError('product', `rating-${product}`, `text-${product}`);
  };

  const chosen = products.filter((p) => draft.products.includes(p.id));
  const message = buildMessage(draft, t.message, t.products, t.outOf, t.consent);

  const openWhatsapp = () => {
    const tab = window.open(whatsappUrl(whatsappHref, message), '_blank');
    if (tab) tab.opener = null;
    setStep(tab ? 'opened' : 'blocked');
  };

  const submit = () => {
    const missing = missingFields(draft);
    setErrors(missing);
    if (missing.length === 0) return openWhatsapp();
    const field = form.current!.querySelector<HTMLElement>(`[name="${missing[0]}"]`);
    field?.focus({ preventScroll: true });
    // Centred: the error under the field stays above the send button.
    field?.scrollIntoView({ block: 'center' });
  };

  const closed = () => {
    if (step === 'opened') setDraft(emptyDraft);
    setStep('form');
    setErrors([]);
    onClose();
  };

  const errorId = (field: RequiredField) => `${id}-${field}-error`;
  const invalid = (field: RequiredField) =>
    errors.includes(field) ? { 'aria-invalid': true, 'aria-describedby': errorId(field) } : {};
  const error = (field: RequiredField): ReactNode =>
    errors.includes(field) && (
      <div
        id={errorId(field)}
        data-testid={`review-error-${field}`}
        className="mt-1.5 text-[13px] font-semibold text-rose"
      >
        {f.errors[field.split('-')[0] as keyof typeof f.errors]}
      </div>
    );

  const bubble = (
    <div
      data-testid="review-message"
      className="max-w-[320px] self-end rounded-[16px] rounded-br-[4px] bg-mint px-4 py-3.5 text-left text-[14px] leading-[1.55] wrap-anywhere whitespace-pre-line text-ink"
    >
      {message}
    </div>
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onClose={closed}
      // pointerdown, not click: selecting text and letting go outside must not close the form.
      onPointerDown={(e) => e.target === dialog.current && dialog.current.close()}
      className="mx-auto mt-auto mb-0 w-full max-w-[560px] overflow-hidden rounded-t-[26px] bg-paper p-0 text-ink backdrop:bg-navy/62 sm:my-auto sm:rounded-[28px] md:max-w-[min(960px,calc(100%-40px))]"
    >
      <button
        type="button"
        aria-label={closeLabel}
        onClick={() => dialog.current!.close()}
        className="absolute top-4 right-4 z-10 flex size-11 cursor-pointer items-center justify-center rounded-full border border-gold/35 bg-paper text-[22px] leading-none text-navy"
      >
        ×
      </button>

      {step !== 'form' ? (
        <div className="flex max-h-[calc(100dvh-44px)] flex-col items-center gap-5 overflow-y-auto px-5 pt-16 pb-8 text-center">
          <h3
            ref={result}
            id={`${id}-title`}
            tabIndex={-1}
            className="m-0 font-heading text-[28px] leading-[1.2] font-medium text-navy outline-none"
          >
            {step === 'opened' ? f.doneTitle : f.blockedTitle}
          </h3>
          <p className="m-0 max-w-[46ch] text-[15px] leading-[1.6] text-lead">
            {step === 'opened' ? f.done : f.blocked}
          </p>
          <div className="flex">{bubble}</div>
          <div className="flex w-full max-w-[320px] flex-col gap-2">
            <button type="button" onClick={openWhatsapp} className={goldButton}>
              {f.reopen}
            </button>
            <button
              type="button"
              onClick={() => setStep('form')}
              className="min-h-11 cursor-pointer text-[14px] font-semibold text-navy"
            >
              {f.edit}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid max-h-[calc(100dvh-44px)] grid-rows-[minmax(0,1fr)] md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <form
            ref={form}
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="flex min-h-0 flex-col"
          >
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-7 pb-4 sm:px-10 sm:pt-9">
              <div className="pr-12 md:pr-0">
                <div className="text-[12px] font-bold tracking-[.16em] text-gold-ink">{f.kicker}</div>
                <h3
                  id={`${id}-title`}
                  className="mt-2 font-heading text-[26px] leading-[1.2] font-medium text-navy sm:text-[30px]"
                >
                  {f.titleA} <em className="text-gold-deep">{f.titleB}</em>
                </h3>
                <p className="mt-2 text-[15px] leading-[1.55] text-lead">{f.lead}</p>
              </div>

              <fieldset className="min-w-0">
                <legend className={legendClass}>
                  {f.product} <span className="text-[13px] font-medium text-muted">{f.productHint}</span>
                </legend>
                <div className="flex flex-wrap gap-2 sm:grid sm:grid-cols-3">
                  {products.map((p) => (
                    <label
                      key={p.id}
                      className={`relative flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[14px] border px-3 py-1.5 text-[13px] font-semibold text-navy has-checked:border-navy has-checked:bg-linen has-checked:inset-ring has-checked:inset-ring-navy sm:px-2 ${focusRing} ${
                        errors.includes('product') ? 'border-rose' : 'border-gold/35'
                      }`}
                    >
                      <input
                        type="checkbox"
                        name="product"
                        value={p.id}
                        checked={draft.products.includes(p.id)}
                        onChange={() => toggle(p.id)}
                        {...invalid('product')}
                        className="absolute inset-0 cursor-pointer opacity-0"
                      />
                      <img src={p.img} alt="" className="size-[26px] flex-none object-contain max-sm:hidden" />
                      {p.shortName}
                      {draft.products.includes(p.id) && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-navy text-[11px] leading-none text-cream"
                        >
                          ✓
                        </span>
                      )}
                    </label>
                  ))}
                </div>
                {error('product')}
              </fieldset>

              {chosen.length === 0 && (
                <p className="rounded-[18px] border border-dashed border-gold/60 px-4 py-5 text-center text-[14px] leading-[1.5] text-muted">
                  {f.productNone}
                </p>
              )}
              {chosen.map((p) => (
                <OpinionCard
                  key={p.id}
                  product={p}
                  opinion={draft.opinions[p.id]}
                  onChange={(key, value) => setOpinion(p.id, key, value)}
                  t={t}
                  invalid={invalid}
                  error={error}
                />
              ))}

              <div className="grid gap-4 sm:grid-cols-2 sm:gap-3.5">
                <div>
                  <label htmlFor={`${id}-name`} className={`block ${legendClass}`}>
                    {f.name}
                  </label>
                  <input
                    id={`${id}-name`}
                    name="name"
                    autoComplete="given-name"
                    maxLength={LIMITS.name}
                    value={draft.name}
                    onChange={(e) => set('name', e.target.value)}
                    {...invalid('name')}
                    className={`h-12 ${inputClass}`}
                  />
                  {error('name')}
                </div>
                <div>
                  <label htmlFor={`${id}-city`} className={`block ${legendClass}`}>
                    {f.city} <span className="text-[13px] font-medium text-muted">{f.optional}</span>
                  </label>
                  <input
                    id={`${id}-city`}
                    name="city"
                    autoComplete="address-level2"
                    maxLength={LIMITS.city}
                    placeholder={f.cityHint}
                    value={draft.city}
                    onChange={(e) => set('city', e.target.value)}
                    className={`h-12 ${inputClass}`}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-start gap-2.5 text-[13px] leading-[1.5] text-lead">
                  <input
                    id={`${id}-consent`}
                    type="checkbox"
                    name="consent"
                    checked={draft.consent}
                    onChange={(e) => set('consent', e.target.checked)}
                    {...invalid('consent')}
                    className="size-[22px] flex-none cursor-pointer accent-navy"
                  />
                  <span>
                    <label htmlFor={`${id}-consent`} className="cursor-pointer">
                      {t.consent}
                    </label>{' '}
                    <a
                      href={privacyHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-gold-ink underline underline-offset-2"
                    >
                      {f.consentMore}
                    </a>
                  </span>
                </div>
                {error('consent')}
              </div>
            </div>

            <div className="border-t border-wheat bg-paper px-5 pt-3 pb-4 text-center sm:px-10">
              <button type="submit" className={goldButton}>
                {f.submit} <span aria-hidden="true">→</span>
              </button>
              <div className="mt-2 text-[12px] text-muted">{f.submitNote}</div>
            </div>
          </form>

          <div className="flex min-h-0 flex-col gap-[18px] overflow-y-auto bg-linear-[168deg] from-cream to-sand px-8 pt-24 pb-9 max-md:hidden">
            <div className="text-[12px] font-bold tracking-[.16em] text-gold-ink">{f.preview}</div>
            {bubble}
            <p className="mt-auto text-[13px] leading-[1.5] text-muted">{f.check}</p>
          </div>
        </div>
      )}
    </dialog>
  );
};
