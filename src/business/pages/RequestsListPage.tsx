import React, { useCallback, useEffect, useState } from 'react';
import { Crown, MapPin, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatEgp } from '../../lib/money';
import {
  businessApi,
  getFriendlyApiError,
  type BusinessDisposalRequest,
} from '../api';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';

type FilterTab = 'all' | 'requested' | 'confirmed' | 'collected' | 'completed' | 'cancelled';

export function RequestsListPage() {
  const { lang, navigate, searchParams } = useApp();
  const { branches } = useBusiness();
  const c = getBusinessCopy(lang);

  const initialFilter = searchParams.get('filter') === 'active' ? 'confirmed' : 'all';
  const [statusFilter, setStatusFilter] = useState<FilterTab>(initialFilter);
  const [branchFilter, setBranchFilter] = useState<string>('all');

  const [items, setItems] = useState<BusinessDisposalRequest[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFirst = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await businessApi.listRequests({
        status: statusFilter,
        branchId: branchFilter,
        limit: 20,
      });
      setItems(res.items);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [branchFilter, lang, statusFilter]);

  useEffect(() => {
    void loadFirst();
  }, [loadFirst]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await businessApi.listRequests({
        status: statusFilter,
        branchId: branchFilter,
        limit: 20,
        cursor: nextCursor,
      });
      setItems((prev) => [...prev, ...res.items]);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  const tabs: Array<{ id: FilterTab; label: string }> = [
    { id: 'all', label: c.isAr ? 'الكل' : 'All' },
    { id: 'requested', label: c.isAr ? 'قيد الانتظار' : 'Requested' },
    { id: 'confirmed', label: c.isAr ? 'المندوب في الطريق' : 'Confirmed' },
    { id: 'collected', label: c.isAr ? 'تم الاستلام' : 'Collected' },
    { id: 'completed', label: c.isAr ? 'مكتملة' : 'Completed' },
    { id: 'cancelled', label: c.isAr ? 'ملغاة' : 'Cancelled' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading type-h1">{c.isAr ? 'طلبات التصريف' : 'Disposal Requests'}</h1>
          <p className="text-sm opacity-80 mt-0.5">
            {c.isAr
              ? 'تابع حالة كل طلب، تتبع المندوب، واطّلع على الفواتير والأثر البيئي.'
              : 'Track every pickup status, live collector route, invoices, and impact receipts.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/c/dispose/new')}
          className="btn-interactive h-11 px-4 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{c.moreMenu.newRequest}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`h-9 px-3 rounded-[10px] text-xs font-extrabold cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[#0F5B4A] text-[#F3EAD8] shadow-xs'
                  : 'bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 text-[#0F5B4A] dark:text-[#F3EAD8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {branches.length > 1 && (
          <select
            aria-label={c.isAr ? 'تصفية حسب الفرع' : 'Filter by branch'}
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="h-9 px-3 rounded-[10px] bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 text-xs font-bold text-[#0F5B4A] dark:text-[#F3EAD8]"
          >
            <option value="all">{c.isAr ? 'كل الفروع' : 'All branches'}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="rounded-[14px] p-4 bg-white dark:bg-[#0D4D3F] border border-red-300 flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-red-700 dark:text-[#FFD60A]">{error}</span>
          <button
            type="button"
            onClick={() => void loadFirst()}
            className="px-3 py-1.5 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{c.retry}</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="biz-card-shadow rounded-[20px] p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 text-center space-y-3">
          <p className="font-accent type-accent opacity-85">
            {c.isAr ? 'لا توجد طلبات في هذا التصنيف حالياً.' : 'No requests match this filter yet.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/c/dispose/new')}
            className="px-4 py-2.5 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
          >
            {c.moreMenu.newRequest}
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((req) => (
            <button
              key={req.id}
              type="button"
              onClick={() => navigate(`/c/requests/${req.id}`)}
              className="biz-card-shadow biz-card-hover w-full rounded-[20px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 text-start flex flex-wrap items-center justify-between gap-3 cursor-pointer"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold">{req.branchName}</span>
                  <span className="num-ltr text-[11px] opacity-65">#{req.id.slice(-6)}</span>
                  {req.isPriority && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#FFD60A] text-[#12352C] text-[10px] font-extrabold">
                      <Crown className="w-3 h-3" />
                      {c.priorityBadge}
                    </span>
                  )}
                  {req.usedFreeTrial && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#0F5B4A]/10 text-[#0F5B4A] dark:bg-[#FFD60A]/20 dark:text-[#FFD60A] text-[10px] font-extrabold">
                      <Sparkles className="w-3 h-3" />
                      {c.freeTrialBadge}
                    </span>
                  )}
                </div>
                <p className="text-xs opacity-80">
                  {req.items
                    .map((i) => `${c.isAr ? i.nameAr : i.nameEn} (${i.quantity} ${i.unit === 'liter' ? c.liter : c.kg})`)
                    .join(' · ')}
                </p>
                <p className="text-[11px] opacity-65 flex items-center gap-1.5">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{req.branchAddress}</span>
                  <span>·</span>
                  <span className="num-ltr">{req.createdAt.slice(0, 10)}</span>
                </p>
              </div>

              <div className="text-end shrink-0 space-y-1">
                <span className="inline-block px-2.5 py-1 rounded-[8px] text-[11px] font-extrabold bg-[#F3EAD8] dark:bg-[#0A4237] text-[#0F5B4A] dark:text-[#FFD60A] border border-[#E9DCC3] dark:border-[#F3EAD8]/15">
                  {c.statuses[req.status]}
                </span>
                <p className="font-heading num-ltr text-sm font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                  {formatEgp(req.actualValuePiasters ?? req.estimatedValuePiasters)} {c.egp}
                </p>
              </div>
            </button>
          ))}

          {nextCursor && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="biz-card-shadow h-10 px-6 rounded-[12px] bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 text-xs font-extrabold text-[#0F5B4A] dark:text-[#F3EAD8] cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? c.loading : c.loadMore}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
