import React from 'react';
import { Crown, Moon, Plus, Sun, Wallet } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCitizenAuth } from '../../citizen/CitizenAuthContext';
import {
  BUSINESS_ACTIVITY_META,
  BUSINESS_PLANS,
} from '../../config/businessPlans';
import { formatEgp } from '../../lib/money';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';

function getBusinessMonogram(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'م';
  const chars = Array.from(cleaned);
  return chars[0] || 'م';
}

/**
 * Shared sticky cream business header mounted once in BusinessShell.
 * Leading side (right in RTL, left in LTR): 40px round business logo/monogram,
 * business name (18px semibold), activity type + main branch name (12px muted),
 * and the single plan chip. Trailing side keeps all utility actions.
 */
export function BusinessHeader() {
  const { lang, toggleLang, theme, toggleTheme, navigate } = useApp();
  const { user } = useCitizenAuth();
  const { business, branches, walletBalancePiasters } = useBusiness();
  const c = getBusinessCopy(lang);
  const isDark = theme === 'dark';

  const effectivePlan = business?.effectivePlanCode ?? 'none';
  const planMeta = BUSINESS_PLANS[effectivePlan];
  const activityMeta = business ? BUSINESS_ACTIVITY_META[business.activityType] : null;
  const mainBranch = branches.find((b) => b.isMain) ?? branches[0] ?? null;

  const businessName = business?.businessName ?? (c.isAr ? 'حساب النشاط' : 'Business Account');
  const activityLabel = activityMeta
    ? c.isAr
      ? activityMeta.labelAr
      : activityMeta.labelEn
    : '';
  const subline = [activityLabel, mainBranch?.name].filter(Boolean).join(' · ');
  const logoSrc = user?.photo && user.photo.trim().length > 0 ? user.photo : null;

  return (
    <header
      data-testid="business-header"
      className="no-print sticky top-0 z-30 bg-[#F3EAD8] dark:bg-[#0A4237] text-[#0F5B4A] dark:text-[#F3EAD8] border-b border-[#0F5B4A]/12 dark:border-[#F3EAD8]/12"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 min-h-[68px] py-2 flex items-center justify-between gap-3">
        {/* Leading side: 40px business logo/monogram + name + activity & main branch + single plan chip */}
        <button
          type="button"
          onClick={() => navigate('/c/dashboard')}
          className="flex items-center gap-3 min-w-0 text-start cursor-pointer rounded-[12px] py-0.5 pe-1 focus-visible:outline-2 focus-visible:outline-[#FFD60A]"
          aria-label={businessName}
        >
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={businessName}
              className="w-10 h-10 rounded-full object-cover border border-[#0F5B4A]/15 dark:border-[#F3EAD8]/20 shrink-0 shadow-xs"
            />
          ) : (
            <span
              aria-hidden="true"
              className="font-heading w-10 h-10 rounded-full bg-[#0F5B4A] dark:bg-[#FFD60A] text-[#F3EAD8] dark:text-[#12352C] flex items-center justify-center text-[17px] font-bold shrink-0 shadow-xs"
            >
              {getBusinessMonogram(businessName)}
            </span>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                data-testid="business-header-name"
                className="font-heading text-[16px] sm:text-[18px] leading-snug py-0.5 font-bold text-[#0F5B4A] dark:text-[#F3EAD8] truncate max-w-[180px] sm:max-w-[260px]"
              >
                {businessName}
              </span>
              {business && (
                <span
                  data-testid="header-plan-badge"
                  className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] text-[11px] font-bold shrink-0 ${
                    effectivePlan === 'premium'
                      ? 'bg-[#FFD60A] text-[#12352C]'
                      : effectivePlan === 'pro'
                        ? 'bg-[#0F5B4A] text-[#F3EAD8] dark:bg-[#F3EAD8] dark:text-[#0F5B4A]'
                        : 'bg-[#FBF6EA] text-[#0F5B4A] dark:bg-[#0D4D3F] dark:text-[#F3EAD8] border border-[#E9DCC3] dark:border-[#F3EAD8]/20'
                  }`}
                >
                  {effectivePlan === 'premium' && <Crown className="w-3 h-3 shrink-0" aria-hidden="true" />}
                  <span className="whitespace-nowrap">{c.isAr ? planMeta.nameAr : planMeta.nameEn}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 min-w-0 mt-0.5">
              {business && (
                <span
                  className={`sm:hidden inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-[6px] text-[10px] font-extrabold shrink-0 ${
                    effectivePlan === 'premium'
                      ? 'bg-[#FFD60A] text-[#12352C]'
                      : effectivePlan === 'pro'
                        ? 'bg-[#0F5B4A] text-[#F3EAD8] dark:bg-[#F3EAD8] dark:text-[#0F5B4A]'
                        : 'bg-[#FBF6EA] text-[#0F5B4A] dark:bg-[#0D4D3F] dark:text-[#F3EAD8] border border-[#E9DCC3] dark:border-[#F3EAD8]/20'
                  }`}
                >
                  {effectivePlan === 'premium' && <Crown className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />}
                  <span className="whitespace-nowrap">{c.isAr ? planMeta.nameAr : planMeta.nameEn}</span>
                </span>
              )}
              {subline && (
                <p className="text-[11.5px] sm:text-[12px] leading-snug font-medium text-[#0F5B4A]/70 dark:text-[#F3EAD8]/75 truncate max-w-[155px] sm:max-w-[340px]">
                  {subline}
                </p>
              )}
            </div>
          </div>
        </button>

        {/* Trailing side: existing actions kept intact */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/c/wallet')}
            className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-[10px] bg-[#FBF6EA] hover:bg-[#EFE4CC] dark:bg-[#0D4D3F] dark:hover:bg-[#14584A] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 text-[#0F5B4A] dark:text-[#F3EAD8] text-xs font-extrabold cursor-pointer transition-colors"
            aria-label={c.nav.wallet}
          >
            <Wallet className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" aria-hidden="true" />
            <span className="num-ltr">
              {formatEgp(walletBalancePiasters)} {c.egp}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/c/dispose/new')}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline whitespace-nowrap">
              {c.isAr ? 'طلب جديد' : 'New Request'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleLang}
            aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
            className="h-9 px-2.5 rounded-[10px] bg-[#FBF6EA] hover:bg-[#EFE4CC] dark:bg-[#0D4D3F] dark:hover:bg-[#14584A] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 text-[#0F5B4A] dark:text-[#F3EAD8] text-xs font-extrabold cursor-pointer transition-colors"
          >
            {lang === 'ar' ? 'EN' : 'عربي'}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Light mode' : 'Dark mode'}
            className="h-9 w-9 rounded-[10px] bg-[#FBF6EA] hover:bg-[#EFE4CC] dark:bg-[#0D4D3F] dark:hover:bg-[#14584A] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 text-[#0F5B4A] dark:text-[#FFD60A] inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
