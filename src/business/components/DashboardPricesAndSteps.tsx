import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatEgp } from '../../lib/money';
import type { BusinessMaterialPrice } from '../api';
import { getBusinessCopy } from '../businessI18n';

interface DashboardPricesAndStepsProps {
  materials: BusinessMaterialPrice[];
  onCreateRequest: () => void;
}

function OilPriceIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-6 h-6"
      aria-hidden="true"
    >
      <path d="M10 3h4v3l3.5 3.5a2 2 0 0 1 .5 1.4V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8.1a2 2 0 0 1 .5-1.4L10 6V3z" />
      <path d="M12 12c-1.5 1.8-2 2.9-2 3.8a2 2 0 0 0 4 0c0-.9-.5-2-2-3.8z" />
    </svg>
  );
}

function CardboardPriceIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-6 h-6"
      aria-hidden="true"
    >
      <path d="M4 8l2.5-4h11L20 8" />
      <rect x="4" y="8" width="16" height="12" rx="2" />
      <path d="M10 4v6h4V4" />
    </svg>
  );
}

function StepIcon({ step }: { step: 1 | 2 | 3 }) {
  if (step === 1) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-5 h-5"
        aria-hidden="true"
      >
        <rect x="5" y="4" width="14" height="16" rx="2" />
        <path d="M9 9h6" />
        <path d="M9 13h6" />
        <path d="M9 17h3" />
      </svg>
    );
  }
  if (step === 2) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-5 h-5"
        aria-hidden="true"
      >
        <path d="M3 7h11v9H3z" />
        <path d="M14 10h4l3 3v3h-7v-6z" />
        <circle cx="7.5" cy="17.5" r="1.8" />
        <circle cx="17.5" cy="17.5" r="1.8" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-5 h-5"
      aria-hidden="true"
    >
      <path d="M19 7V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" />
      <path d="M3 9h16a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v0a2 2 0 0 1 2-2h6" />
    </svg>
  );
}

/**
 * Compact lower-dashboard block showing live Today's Prices (used cooking oil
 * and cardboard read dynamically from the catalog API) alongside 3 quick pickup steps.
 */
export function DashboardPricesAndSteps({
  materials,
  onCreateRequest,
}: DashboardPricesAndStepsProps) {
  const { lang, dir } = useApp();
  const c = getBusinessCopy(lang);
  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  const oilItem = materials.find((m) => m.key === 'used_frying_oil') ?? null;
  const cardboardItem = materials.find((m) => m.key === 'cardboard') ?? null;

  const steps: Array<{
    step: 1 | 2 | 3;
    title: string;
    tileClass: string;
    iconClass: string;
  }> = [
    {
      step: 1,
      title: c.isAr
        ? 'حدّد الخامات والكمية التقريبية وموعد الاستلام المناسب لفرعك'
        : 'Choose your materials, estimated quantity, and preferred branch window',
      tileClass: 'bg-[#0F5B4A] dark:bg-[#0D4D3F]',
      iconClass: 'text-[#F3EAD8] dark:text-[#FFD60A]',
    },
    {
      step: 2,
      title: c.isAr
        ? 'يصلك المندوب في الموعد، يزن الخامات بدقة، ويسجّل الاستلام فوراً'
        : 'Our collector arrives on time, weighs the batch on site, and logs pickup',
      tileClass: 'bg-[#FFD60A] dark:bg-[#FFD60A]',
      iconClass: 'text-[#12352C] dark:text-[#12352C]',
    },
    {
      step: 3,
      title: c.isAr
        ? 'يُضاف العائد مباشرةً لمحفظة نشاطك مع فاتورة رسمية وإيصال أثر بيئي'
        : 'Your payout lands directly in your wallet with an invoice and impact receipt',
      tileClass: 'bg-[#0F5B4A] dark:bg-[#0D4D3F]',
      iconClass: 'text-[#FFD60A] dark:text-[#FFD60A]',
    },
  ];

  return (
    <section
      data-testid="dashboard-prices-and-steps"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4"
    >
      {/* Today's Live Catalog Prices */}
      <div className="lg:col-span-5 biz-card-shadow rounded-[20px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 flex flex-col justify-between gap-3">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#F3EAD8]">
                {c.isAr ? 'أسعار اليوم للشراء' : "Today's Buyback Prices"}
              </h2>
              <p className="text-[12px] text-[#0F5B4A]/65 dark:text-[#F3EAD8]/70 mt-0.5">
                {c.isAr
                  ? 'أسعار مباشرة من كتالوج مُجاور المعتمدة للاستلام'
                  : 'Live rates directly from the Mugawer pickup catalog'}
              </p>
            </div>
            <button
              type="button"
              onClick={onCreateRequest}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0F5B4A] dark:text-[#FFD60A] hover:underline cursor-pointer shrink-0"
            >
              <span>{c.isAr ? 'اطلب الآن' : 'Book pickup'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
            {oilItem && (
              <div
                data-price-card="used_frying_oil"
                className="biz-card-hover rounded-[16px] p-3.5 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 flex items-center gap-3"
              >
                <span className="w-10 h-10 rounded-[12px] bg-[#FFD60A] text-[#12352C] flex items-center justify-center shrink-0">
                  <OilPriceIcon />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0F5B4A]/70 dark:text-[#F3EAD8]/80 truncate">
                    {c.isAr ? oilItem.nameAr : oilItem.nameEn}
                  </p>
                  <p className="font-heading num-ltr text-[21px] leading-tight font-bold text-[#0F5B4A] dark:text-[#FFD60A] mt-0.5">
                    {formatEgp(oilItem.unitPricePiasters)}{' '}
                    <span className="font-ui text-[12px] font-bold text-[#0F5B4A]/70 dark:text-[#F3EAD8]/80">
                      {c.egp} / {oilItem.defaultUnit === 'liter' ? c.liter : c.kg}
                    </span>
                  </p>
                </div>
              </div>
            )}

            {cardboardItem && (
              <div
                data-price-card="cardboard"
                className="biz-card-hover rounded-[16px] p-3.5 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 flex items-center gap-3"
              >
                <span className="w-10 h-10 rounded-[12px] bg-[#0F5B4A] dark:bg-[#0D4D3F] text-[#FFD60A] flex items-center justify-center shrink-0">
                  <CardboardPriceIcon />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0F5B4A]/70 dark:text-[#F3EAD8]/80 truncate">
                    {c.isAr ? cardboardItem.nameAr : cardboardItem.nameEn}
                  </p>
                  <p className="font-heading num-ltr text-[21px] leading-tight font-bold text-[#0F5B4A] dark:text-[#FFD60A] mt-0.5">
                    {formatEgp(cardboardItem.unitPricePiasters)}{' '}
                    <span className="font-ui text-[12px] font-bold text-[#0F5B4A]/70 dark:text-[#F3EAD8]/80">
                      {c.egp} / {cardboardItem.defaultUnit === 'liter' ? c.liter : c.kg}
                    </span>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3 Quick Pickup Steps */}
      <div className="lg:col-span-7 biz-card-shadow rounded-[20px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-3">
        <div>
          <h2 className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#F3EAD8]">
            {c.isAr ? 'كيف يتم طلب الاستلام في 3 خطوات' : 'How a Pickup Works in 3 Steps'}
          </h2>
          <p className="text-[12px] text-[#0F5B4A]/65 dark:text-[#F3EAD8]/70 mt-0.5">
            {c.isAr
              ? 'من تسجيل الطلب وحتى وصول المستحقات إلى محفظتك'
              : 'From booking a slot to receiving your wallet payout'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {steps.map((item) => (
            <div
              key={item.step}
              className="rounded-[16px] p-3 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#E9DCC3] dark:border-[#F3EAD8]/12 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${item.tileClass} ${item.iconClass}`}
                >
                  <StepIcon step={item.step} />
                </span>
                <span className="num-ltr text-[12px] font-extrabold text-[#0F5B4A]/50 dark:text-[#FFD60A]/75">
                  0{item.step}
                </span>
              </div>
              <p className="text-[12px] leading-snug font-semibold text-[#12352C] dark:text-[#F3EAD8]/90">
                {item.title}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
