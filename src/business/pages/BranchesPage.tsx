import React, { useState } from 'react';
import { Building2, Clock, Lock, MapPin, Plus, Snowflake } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BUSINESS_PLANS, hasBusinessFeature } from '../../config/businessPlans';
import { MapPinPreview } from '../../citizen/components/MapPinPreview';
import { businessApi, getFriendlyApiError } from '../api';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';

export function BranchesPage() {
  const { lang, navigate } = useApp();
  const { business, branches, refreshBusiness } = useBusiness();
  const c = getBusinessCopy(lang);

  const effectivePlan = business?.effectivePlanCode ?? 'none';
  const unlocked = hasBusinessFeature(effectivePlan, 'multiBranch');
  const maxBranches = BUSINESS_PLANS[effectivePlan].maxBranches;
  const activeCount = branches.filter((b) => b.active).length;

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [workingHours, setWorkingHours] = useState('09:00 - 23:00');
  const [lat, setLat] = useState<number | null>(30.0444);
  const [lng, setLng] = useState<number | null>(31.2357);
  const [governorate, setGovernorate] = useState<string | undefined>('Cairo');
  const [countryCode, setCountryCode] = useState<string | undefined>('eg');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await businessApi.createBranch({
        name: name.trim(),
        address: address.trim(),
        lat,
        lng,
        workingHours: workingHours.trim(),
        governorate,
        countryCode,
      });
      setName('');
      setAddress('');
      setNotice(c.isAr ? 'تمت إضافة الفرع الجديد بنجاح.' : 'New branch added successfully.');
      await refreshBusiness();
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (branchId: string, nextActive: boolean) => {
    setError(null);
    try {
      await businessApi.updateBranch(branchId, { active: nextActive });
      await refreshBusiness();
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="type-h1">{c.moreMenu.branches}</h1>
          <p className="text-sm opacity-80 mt-0.5">
            {c.isAr
              ? `الفروع النشطة حالياً: ${activeCount} من ${maxBranches}.`
              : `Active branches: ${activeCount} of ${maxBranches}.`}
          </p>
        </div>
      </div>

      {!unlocked && (
        <div className="biz-card-shadow rounded-[20px] p-4 sm:p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-bold">
            <Lock className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>
              {c.isAr
                ? 'إدارة حتى 5 فروع متاحة في باقة بريميوم (Premium). الفرع الرئيسي يظل متاحاً دائماً.'
                : 'Managing up to 5 branches unlocks on Premium. Your main branch is always active.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/c/subscriptions')}
            className="px-4 py-2 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
          >
            {c.upgradeCta}
          </button>
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-[12px] p-3.5 bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-[12px] p-3.5 bg-red-50 dark:bg-[#0A4237] border border-red-300 text-xs font-bold text-red-700 dark:text-[#FFD60A]">
          {error}
        </div>
      )}

      {/* Existing Branches */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {branches.map((br) => (
          <div
            key={br.id}
            className="biz-card-shadow biz-card-hover rounded-[20px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A] shrink-0" />
                <h2 className="text-sm font-extrabold">{br.name}</h2>
              </div>
              <div className="flex items-center gap-1.5">
                {br.isMain && (
                  <span className="px-2 py-0.5 rounded-[6px] bg-[#0F5B4A] text-[#FFD60A] text-[10px] font-extrabold">
                    {c.isAr ? 'رئيسي' : 'Main'}
                  </span>
                )}
                {br.frozen && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-blue-100 text-blue-800 text-[10px] font-extrabold">
                    <Snowflake className="w-3 h-3" />
                    {c.isAr ? 'مجمد (يتطلب بريميوم)' : 'Frozen'}
                  </span>
                )}
                {!br.active && (
                  <span className="px-2 py-0.5 rounded-[6px] bg-gray-200 text-gray-700 text-[10px] font-extrabold">
                    {c.isAr ? 'معطل' : 'Inactive'}
                  </span>
                )}
              </div>
            </div>

            <p className="text-xs opacity-80 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{br.address}</span>
            </p>
            <p className="text-xs opacity-75 flex items-center gap-1.5 num-ltr">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{br.workingHours}</span>
            </p>

            {unlocked && !br.isMain && !br.frozen && (
              <div className="pt-2 border-t border-[#12352C]/10 dark:border-[#F3EAD8]/10 flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleToggleActive(br.id, !br.active)}
                  className="px-3 py-1.5 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
                >
                  {br.active
                    ? c.isAr
                      ? 'تعطيل الفرع'
                      : 'Deactivate'
                    : c.isAr
                      ? 'إعادة تفعيل'
                      : 'Reactivate'}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Add Branch Form (Premium only, up to 5) */}
      {unlocked && activeCount < maxBranches && (
        <form
          onSubmit={handleAddBranch}
          className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-4"
        >
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{c.isAr ? 'إضافة فرع جديد' : 'Add New Branch'}</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="br-name" className="block text-xs font-bold mb-1">
                {c.isAr ? 'اسم الفرع *' : 'Branch name *'}
              </label>
              <input
                id="br-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={c.isAr ? 'مثال: فرع الزمالك' : 'e.g. Zamalek Branch'}
                className="w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-sm"
              />
            </div>

            <div>
              <label htmlFor="br-hours" className="block text-xs font-bold mb-1">
                {c.isAr ? 'ساعات العمل' : 'Working hours'}
              </label>
              <input
                id="br-hours"
                type="text"
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                className="num-ltr w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="br-addr" className="block text-xs font-bold mb-1">
                {c.isAr ? 'عنوان الفرع *' : 'Branch address *'}
              </label>
              <input
                id="br-addr"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={c.isAr ? 'شارع 26 يوليو، الزمالك، القاهرة' : '26th of July St, Zamalek, Cairo'}
                className="w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-sm"
              />
            </div>
          </div>

          <MapPinPreview
            lat={lat}
            lng={lng}
            address={address}
            onChange={(loc) => {
              setAddress(loc.address);
              setLat(loc.lat);
              setLng(loc.lng);
              setGovernorate(loc.governorate);
              setCountryCode(loc.countryCode);
            }}
          />

          <button
            type="submit"
            disabled={saving}
            className="h-11 px-6 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            {saving ? c.loading : c.isAr ? 'حفظ الفرع الجديد' : 'Save New Branch'}
          </button>
        </form>
      )}
    </div>
  );
}
