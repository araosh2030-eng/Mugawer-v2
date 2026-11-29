import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  HelpCircle,
  KeyRound,
  Send,
  Trash2,
} from 'lucide-react';
import {
  BUSINESS_ACTIVITY_META,
  BUSINESS_ACTIVITY_TYPES,
  type BusinessActivityType,
} from '../../config/businessPlans';
import { validateStrongPassword } from '../../lib/citizenRules';
import { useApp } from '../../context/AppContext';
import { useCitizenAuth } from '../../citizen/CitizenAuthContext';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';
import { businessApi, getFriendlyApiError } from '../api';

export function BusinessAccountPage() {
  const { lang, setLang, navigate } = useApp();
  const { user, logout } = useCitizenAuth();
  const { business, refreshBusiness } = useBusiness();
  const c = getBusinessCopy(lang);

  const [businessName, setBusinessName] = useState(business?.businessName ?? '');
  const [activityType, setActivityType] = useState<BusinessActivityType>(
    business?.activityType ?? 'restaurant'
  );
  const [responsibleName, setResponsibleName] = useState(business?.responsibleName ?? '');
  const [commercialRegister, setCommercialRegister] = useState(business?.commercialRegister ?? '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!business) return;
    setBusinessName(business.businessName);
    setActivityType(business.activityType);
    setResponsibleName(business.responsibleName);
    setCommercialRegister(business.commercialRegister ?? '');
  }, [business]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr(null);
    setProfileMsg(null);
    setProfileSaving(true);
    try {
      await businessApi.updateAccount({
        businessName: businessName.trim(),
        activityType,
        responsibleName: responsibleName.trim(),
        commercialRegister: commercialRegister.trim(),
        language: lang,
      });
      await refreshBusiness();
      setProfileMsg(c.isAr ? 'تم حفظ بيانات النشاط بنجاح.' : 'Business profile saved.');
    } catch (err) {
      setProfileErr(getFriendlyApiError(err, lang));
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    setPwMsg(null);
    const check = validateStrongPassword(newPassword);
    if (!check.valid) {
      setPwErr(
        c.isAr
          ? 'كلمة المرور الجديدة يجب أن لا تقل عن 8 أحرف وتحتوي على رمز خاص.'
          : 'New password must be at least 8 characters and include a symbol.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr(c.isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
      return;
    }

    setPwSaving(true);
    try {
      await businessApi.changePassword({ currentPassword, newPassword, confirmPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg(c.isAr ? 'تم تغيير كلمة المرور بنجاح.' : 'Password updated successfully.');
    } catch (err) {
      setPwErr(getFriendlyApiError(err, lang));
    } finally {
      setPwSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setProfileErr(null);
    try {
      await businessApi.deleteAccount();
      await logout();
      navigate('/');
    } catch (err) {
      setProfileErr(getFriendlyApiError(err, lang));
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="type-h1 font-extrabold">{c.isAr ? 'الحساب والإعدادات' : 'Account & Settings'}</h1>
        <p className="text-sm opacity-80 mt-1">
          {c.isAr
            ? 'عدّل بيانات نشاطك التجاري أو اللغة أو كلمة المرور.'
            : 'Update your business details, preferred language, or password.'}
        </p>
      </div>

      {/* Business Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">{c.isAr ? 'بيانات النشاط' : 'Business Details'}</h2>
          {user && (
            <span className="num-ltr text-xs font-bold opacity-75">
              @{user.username} · {user.mobile}
            </span>
          )}
        </div>

        {profileErr && (
          <p role="alert" className="rounded-[10px] p-3 bg-red-50 dark:bg-[#0A4237] text-xs font-bold text-red-700 dark:text-[#FFD60A]">
            {profileErr}
          </p>
        )}
        {profileMsg && (
          <p role="status" className="rounded-[10px] p-3 bg-[#0F5B4A]/10 text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
            {profileMsg}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="acc-biz-name" className="block text-xs font-bold mb-1.5">
              {c.isAr ? 'اسم المطعم / المحل' : 'Business name'}
            </label>
            <input
              id="acc-biz-name"
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>

          <div>
            <label htmlFor="acc-activity" className="block text-xs font-bold mb-1.5">
              {c.isAr ? 'نوع النشاط' : 'Activity type'}
            </label>
            <select
              id="acc-activity"
              value={activityType}
              onChange={(e) => setActivityType(e.target.value as BusinessActivityType)}
              className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            >
              {BUSINESS_ACTIVITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {c.isAr ? BUSINESS_ACTIVITY_META[t].labelAr : BUSINESS_ACTIVITY_META[t].labelEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="acc-resp" className="block text-xs font-bold mb-1.5">
              {c.isAr ? 'اسم الشخص المسؤول' : 'Responsible person'}
            </label>
            <input
              id="acc-resp"
              type="text"
              required
              value={responsibleName}
              onChange={(e) => setResponsibleName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>

          <div>
            <label htmlFor="acc-cr" className="block text-xs font-bold mb-1.5">
              {c.isAr ? 'السجل التجاري (اختياري)' : 'Commercial register (optional)'}
            </label>
            <input
              id="acc-cr"
              type="text"
              value={commercialRegister}
              onChange={(e) => setCommercialRegister(e.target.value)}
              className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span className="text-xs font-bold">{c.isAr ? 'لغة التطبيق:' : 'App language:'}</span>
            <button
              type="button"
              onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
              className="h-9 px-3 rounded-[9px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-extrabold cursor-pointer"
            >
              {lang === 'ar' ? 'التبديل إلى English' : 'Switch to العربية'}
            </button>
          </div>

          <button
            type="submit"
            disabled={profileSaving}
            className="btn-interactive h-11 px-6 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-60"
          >
            {profileSaving ? c.loading : c.isAr ? 'حفظ التغييرات' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <h2 className="text-base font-extrabold">{c.isAr ? 'تغيير كلمة المرور' : 'Change Password'}</h2>
        </div>

        {pwErr && (
          <p role="alert" className="rounded-[10px] p-3 bg-red-50 dark:bg-[#0A4237] text-xs font-bold text-red-700 dark:text-[#FFD60A]">
            {pwErr}
          </p>
        )}
        {pwMsg && (
          <p role="status" className="rounded-[10px] p-3 bg-[#0F5B4A]/10 text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
            {pwMsg}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="acc-cur-pw" className="block text-xs font-bold mb-1">
              {c.isAr ? 'كلمة المرور الحالية' : 'Current password'}
            </label>
            <input
              id="acc-cur-pw"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
          <div>
            <label htmlFor="acc-new-pw" className="block text-xs font-bold mb-1">
              {c.isAr ? 'كلمة المرور الجديدة' : 'New password'}
            </label>
            <input
              id="acc-new-pw"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
          <div>
            <label htmlFor="acc-cfm-pw" className="block text-xs font-bold mb-1">
              {c.isAr ? 'تأكيد كلمة المرور' : 'Confirm new password'}
            </label>
            <input
              id="acc-cfm-pw"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={pwSaving}
          className="h-10 px-5 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold cursor-pointer disabled:opacity-60"
        >
          {pwSaving ? c.loading : c.isAr ? 'تحديث كلمة المرور' : 'Update Password'}
        </button>
      </form>

      {/* Danger Zone: Delete Account */}
      <div className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-red-300/60 dark:border-red-400/30 space-y-3">
        <div className="flex items-center gap-2 text-red-700 dark:text-[#FFD60A]">
          <AlertTriangle className="w-4 h-4" />
          <h2 className="text-base font-extrabold">{c.isAr ? 'حذف حساب النشاط' : 'Delete Business Account'}</h2>
        </div>
        <p className="text-xs opacity-80">
          {c.isAr
            ? 'سيتم إغلاق الحساب نهائياً وتسجيل خروجك مع الحفاظ على سلامة السجلات المالية.'
            : 'Permanently closes this business account and signs you out while preserving ledger integrity.'}
        </p>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="h-10 px-4 rounded-[10px] border border-red-400 text-red-700 dark:text-red-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>{c.isAr ? 'طلب حذف الحساب' : 'Delete Account'}</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteAccount()}
              className="h-10 px-4 rounded-[10px] bg-red-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {deleting ? c.loading : c.isAr ? 'تأكيد الحذف النهائي' : 'Confirm Permanent Deletion'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="h-10 px-4 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
            >
              {c.isAr ? 'تراجع' : 'Cancel'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const BUSINESS_FAQ = [
  {
    qAr: 'ما هي رسوم طلب التصريف لأول مرة؟',
    qEn: 'How much does the first disposal request cost?',
    aAr: 'أول طلب تصريف لأي مطعم أو محل جديد مجاني تماماً (0 ج.م). بعد ذلك، يدفع غير المشترك 10 ج.م لكل طلب من المحفظة، أو يشترك في برو (50 ج.م/شهرياً) أو بريميوم (100 ج.م/شهرياً) لطلبات غير محدودة بدون رسوم.',
    aEn: 'Your very first disposal request is 100% free (0 EGP). Afterwards, non-subscribers pay 10 EGP per request from their wallet, or subscribe to Pro (50 EGP/mo) or Premium (100 EGP/mo) for unlimited 0 EGP requests.',
  },
  {
    qAr: 'كيف أستلم قيمة الخامات التي أبيعها (زيت، كرتون، بلاستيك)؟',
    qEn: 'How do I receive payment for recycled materials?',
    aAr: 'بمجرد وزن المندوب للكميات الفعلية وإتمام الطلب، تضاف القيمة تلقائياً إلى محفظة النشاط مع إصدار فاتورة وإيصال أثر بيئي فوري.',
    aEn: 'As soon as the collector weighs the actual quantities and completes the pickup, the full payout is credited to your business wallet with an official invoice and environmental impact receipt.',
  },
  {
    qAr: 'هل أسترد رسوم الـ 10 ج.م إذا ألغيت الطلب؟',
    qEn: 'Do I get the 10 EGP fee refunded if I cancel?',
    aAr: 'نعم، إذا ألغيت الطلب وهو ما زال في حالة "تم الطلب" قبل تأكيد المندوب، يتم رد مبلغ الـ 10 ج.م تلقائياً إلى محفظتك فوراً.',
    aEn: 'Yes — cancelling while the request is still in "Requested" status immediately refunds the 10 EGP fee back to your wallet.',
  },
  {
    qAr: 'ما الفرق بين باقة برو وباقة بريميوم؟',
    qEn: 'What is the difference between Pro and Premium?',
    aAr: 'برو (50 ج.م/شهرياً) تمنحك طلبات مجانية + جدولة دورية + فواتير + تتبع حي للفرع الرئيسي. بريميوم (100 ج.م/شهرياً) تضيف أولوية تنفيذ، تقارير شهرية مع تصدير CSV، وإدارة حتى 5 فروع.',
    aEn: 'Pro (50 EGP/mo) unlocks 0-fee requests, recurring schedules, invoices, and live tracking for your main branch. Premium (100 EGP/mo) adds priority dispatch, monthly CSV reports, and up to 5 branches.',
  },
];

export function BusinessSupportPage() {
  const { lang } = useApp();
  const c = getBusinessCopy(lang);

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittedId(null);
    if (subject.trim().length < 3 || message.trim().length < 5) {
      setError(
        c.isAr
          ? 'يرجى كتابة عنوان واضح وتفاصيل الرسالة.'
          : 'Please enter a clear subject and message.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await businessApi.submitSupport({
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubmittedId(res.ticket.id);
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="type-h1 font-extrabold">{c.isAr ? 'الدعم الفني للمطاعم والمحلات' : 'Business Support'}</h1>
        <p className="text-sm opacity-80 mt-1">
          {c.isAr
            ? 'إجابات سريعة على أكثر الأسئلة شيوعاً أو تواصل مباشرة مع فريق دعم الأعمال.'
            : 'Quick answers for businesses or open a ticket with our operations support team.'}
        </p>
      </div>

      {/* FAQ */}
      <div className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-3">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <h2 className="text-base font-extrabold">{c.isAr ? 'الأسئلة الشائعة' : 'Frequently Asked Questions'}</h2>
        </div>

        <div className="space-y-2.5">
          {BUSINESS_FAQ.map((item, idx) => (
            <details
              key={idx}
              className="rounded-[12px] p-3.5 bg-[#F3EAD8]/55 dark:bg-[#0A4237] group"
            >
              <summary className="text-sm font-extrabold cursor-pointer">
                {c.isAr ? item.qAr : item.qEn}
              </summary>
              <p className="text-xs opacity-85 mt-2 leading-relaxed">
                {c.isAr ? item.aAr : item.aEn}
              </p>
            </details>
          ))}
        </div>
      </div>

      {/* Contact Ticket Form */}
      <form
        onSubmit={handleSubmit}
        className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-4"
      >
        <h2 className="text-base font-extrabold">{c.isAr ? 'أرسل تذكرة دعم' : 'Send a Support Ticket'}</h2>

        {error && (
          <p role="alert" className="rounded-[10px] p-3 bg-red-50 dark:bg-[#0A4237] text-xs font-bold text-red-700 dark:text-[#FFD60A]">
            {error}
          </p>
        )}

        {submittedId && (
          <div
            role="status"
            className="rounded-[12px] p-3.5 bg-[#0F5B4A]/10 text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {c.isAr
                ? `تم استلام تذكرتك بنجاح (رقم مرجعي: ${submittedId}). سنتواصل معك قريباً.`
                : `Ticket received (Ref: ${submittedId}). Our team will follow up shortly.`}
            </span>
          </div>
        )}

        <div>
          <label htmlFor="sup-subject" className="block text-xs font-bold mb-1.5">
            {c.isAr ? 'موضوع المشكلة أو الاستفسار' : 'Subject'}
          </label>
          <input
            id="sup-subject"
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={c.isAr ? 'مثال: استفسار عن فاتورة أو جدول سحب' : 'e.g., Invoice or pickup schedule question'}
            className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
          />
        </div>

        <div>
          <label htmlFor="sup-message" className="block text-xs font-bold mb-1.5">
            {c.isAr ? 'التفاصيل' : 'Details'}
          </label>
          <textarea
            id="sup-message"
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={c.isAr ? 'اشرح لنا كيف يمكننا مساعدتك...' : 'Tell us how we can help...'}
            className="w-full p-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="btn-interactive h-11 px-6 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Send className="w-4 h-4" />
          <span>{busy ? c.loading : c.isAr ? 'إرسال التذكرة' : 'Submit Ticket'}</span>
        </button>
      </form>
    </div>
  );
}
