import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FileText,
  HelpCircle,
  Lock,
  MapPin,
  Share2,
  Shield,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCitizenAuth } from '../CitizenAuthContext';
import { getCitizenCopy } from '../citizenI18n';
import {
  citizenApi,
  getFriendlyApiError,
  type InviteStats,
  type SavedAddress,
} from '../api';
import { MapPinPreview } from '../components/MapPinPreview';
import { RetryBanner } from '../components/RetryBanner';
import { readAndCompressImage } from '../components/photoUtils';
import {
  INVITE_GOAL_COUNT,
  POINTS_PER_INVITE,
  validateStrongPassword,
} from '../../lib/citizenRules';
import { SERVICE_AREA_UNAVAILABLE_MESSAGE } from '../../config/serviceAreas';

// ============================================================================
// 1. ACCOUNT PAGE (/b/account)
// ============================================================================
export function AccountPage() {
  const { lang, toggleLang, theme, toggleTheme, navigate } = useApp();
  const { user, updateUserLocal, deleteAccount } = useCitizenAuth();
  const c = getCitizenCopy(lang);

  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [secondName, setSecondName] = useState(user?.secondName ?? '');
  const [mobile, setMobile] = useState(user?.mobile ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [photo, setPhoto] = useState(user?.photo ?? '');

  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [newLabel, setNewLabel] = useState('');
  const [newAddrText, setNewAddrText] = useState('');
  const [newAddrLat, setNewAddrLat] = useState<number | null>(null);
  const [newAddrLng, setNewAddrLng] = useState<number | null>(null);
  const [newAddrGov, setNewAddrGov] = useState('');
  const [newAddrCountry, setNewAddrCountry] = useState('');
  const [newAddrAllowed, setNewAddrAllowed] = useState(true);

  const [inviteStats, setInviteStats] = useState<InviteStats>({
    count: 0,
    goal: INVITE_GOAL_COUNT,
    pointsPerInvite: POINTS_PER_INVITE,
    totalPointsEarned: 0,
  });

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [copiedInvite, setCopiedInvite] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingAccountData, setLoadingAccountData] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadAccountData = async () => {
    setLoadingAccountData(true);
    setLoadError(null);
    try {
      const [addrRes, invRes] = await Promise.all([
        citizenApi.getAddresses(),
        citizenApi.getInviteStats(),
      ]);
      setAddresses(addrRes.addresses);
      setInviteStats(invRes);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingAccountData(false);
    }
  };

  useEffect(() => {
    void loadAccountData();
  }, []);

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName);
      setSecondName(user.secondName);
      setMobile(user.mobile);
      setUsername(user.username);
      setPhoto(user.photo);
    }
  }, [user]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndCompressImage(file, 400, 0.8);
      setPhoto(dataUrl);
    } catch {
      setError(lang === 'ar' ? 'ملف صورة غير صالح.' : 'Invalid image file.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await citizenApi.updateProfile({
        firstName: firstName.trim(),
        secondName: secondName.trim(),
        mobile: mobile.trim(),
        username: username.trim(),
        language: lang,
        photo,
      });
      updateUserLocal(res.user);
      setNotice(lang === 'ar' ? 'تم حفظ بياناتك بنجاح.' : 'Profile updated successfully.');
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!newAddrAllowed) {
      setError(SERVICE_AREA_UNAVAILABLE_MESSAGE[lang]);
      return;
    }
    try {
      await citizenApi.addAddress({
        label: newLabel.trim() || (lang === 'ar' ? 'عنوان إضافي' : 'Extra Address'),
        text: newAddrText.trim(),
        lat: newAddrLat,
        lng: newAddrLng,
        governorate: newAddrGov || undefined,
        countryCode: newAddrCountry || undefined,
        isDefault: addresses.length === 0,
      });
      setNewLabel('');
      setNewAddrText('');
      setNewAddrLat(null);
      setNewAddrLng(null);
      setNewAddrGov('');
      setNewAddrCountry('');
      setNewAddrAllowed(true);
      setNotice(lang === 'ar' ? 'تم حفظ العنوان الجديد.' : 'New address saved.');
      await loadAccountData();
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      await citizenApi.deleteAddress(id);
      await loadAccountData();
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  const pwdEval = validateStrongPassword(newPassword);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!pwdEval.valid) {
      setError(
        lang === 'ar'
          ? 'كلمة المرور الجديدة لازم تكون 8 حروف على الأقل وتحتوي على رمز.'
          : 'New password must be at least 8 characters and include a symbol.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(c.auth.passwordMismatch);
      return;
    }
    try {
      await citizenApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(lang === 'ar' ? 'تم تغيير كلمة المرور بنجاح.' : 'Password updated successfully.');
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/register?role=citizen&ref=${encodeURIComponent(user?.username ?? 'neighbor')}`
      : 'https://mugawer.eg/register?role=citizen';

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // ignore
    }
  };

  const handlePermanentDelete = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      navigate('/');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete account.');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 text-start max-w-4xl">
      <div>
        <h2 className="text-2xl font-extrabold flex items-center gap-2">
          <User className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.account.title}</span>
        </h2>
        <p className="text-sm opacity-80 mt-1">{c.account.subtitle}</p>
      </div>

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadAccountData()}
          retrying={loadingAccountData}
        />
      )}

      {notice && (
        <div className="rounded-[10px] p-3.5 bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#FFD60A]" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-[10px] p-3.5 bg-red-50 dark:bg-[#0D4D3F] border border-red-300 dark:border-[#FFD60A] text-xs font-bold text-red-700 dark:text-[#FFD60A]"
        >
          {error}
        </div>
      )}

      {/* 1. Profile Edit */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-4"
      >
        <h3 className="text-base font-extrabold">{c.account.profileSection}</h3>

        <div className="flex items-center gap-4">
          {photo ? (
            <img
              src={photo}
              alt={firstName}
              className="w-16 h-16 rounded-full object-cover border-2 border-[#0F5B4A] dark:border-[#FFD60A]"
            />
          ) : (
            <span className="w-16 h-16 rounded-full bg-[#0F5B4A] text-[#FFD60A] text-xl font-extrabold inline-flex items-center justify-center">
              {firstName.charAt(0).toUpperCase() || 'M'}
            </span>
          )}
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{c.account.photoBtn}</span>
            <input type="file" accept="image/*" onChange={handlePhotoChange} className="sr-only" />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold mb-1">{c.auth.firstName}</label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">{c.auth.secondName}</label>
            <input
              type="text"
              value={secondName}
              onChange={(e) => setSecondName(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">{c.auth.mobile}</label>
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="num-ltr w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">{c.auth.usernameLabel}</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="num-ltr w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          className="px-6 h-10 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
        >
          {c.save}
        </button>
      </form>

      {/* 2. Saved Addresses Manager */}
      <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-4">
        <h3 className="text-base font-extrabold flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.account.addressesSection}</span>
        </h3>

        <div className="space-y-2">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="p-3 rounded-[10px] bg-[#F3EAD8]/60 dark:bg-[#0A4237] flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold">{addr.label}</p>
                <p className="text-xs opacity-80">{addr.text}</p>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteAddress(addr.id)}
                aria-label="Delete address"
                className="p-2 rounded-[8px] text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-[#0D4D3F] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddAddress} className="pt-3 border-t border-[#12352C]/10 dark:border-[#F3EAD8]/10 space-y-3">
          <div>
            <label htmlFor="acc-addr-label" className="block text-xs font-bold mb-1">
              {c.account.addressNameLabel}
            </label>
            <input
              id="acc-addr-label"
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder={lang === 'ar' ? 'الشغل / بيت العائلة' : 'Work / Parents Home'}
              className="w-full sm:w-72 h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
          <MapPinPreview
            address={newAddrText}
            lat={newAddrLat}
            lng={newAddrLng}
            onChange={(next) => {
              setNewAddrText(next.address);
              setNewAddrLat(next.lat);
              setNewAddrLng(next.lng);
              if (next.governorate !== undefined) setNewAddrGov(next.governorate);
              if (next.countryCode !== undefined) setNewAddrCountry(next.countryCode);
              if (next.serviceAreaAllowed !== undefined) {
                setNewAddrAllowed(next.serviceAreaAllowed);
              }
            }}
            inputId="acc-addr-text"
          />
          <button
            type="submit"
            disabled={!newAddrAllowed}
            className="px-5 h-10 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            {c.account.addAddressBtn}
          </button>
        </form>
      </div>

      {/* 3. Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-4"
      >
        <h3 className="text-base font-extrabold flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.account.passwordSection}</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold mb-1">{c.account.currentPassword}</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">{c.account.newPassword}</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">{c.account.confirmNewPassword}</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
        </div>
        <p className="text-xs opacity-75">
          {c.auth.passwordRuleLen} · {c.auth.passwordRuleSym}
        </p>
        <button
          type="submit"
          className="px-5 h-10 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold cursor-pointer"
        >
          {c.account.updatePasswordBtn}
        </button>
      </form>

      {/* 4. Invite Friends + Language/Theme */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-3.5">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{c.account.inviteSection}</span>
          </h3>
          <p className="text-xs leading-relaxed opacity-90 font-medium">{c.account.inviteDesc}</p>

          {/* Goal: Invite 10 friends + live counter */}
          <div className="rounded-[10px] p-3 bg-[#F3EAD8]/70 dark:bg-[#0A4237] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                {c.account.inviteGoal}
              </span>
              <span className="num-ltr font-extrabold">
                {inviteStats.count} / {inviteStats.goal}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#12352C]/12 dark:bg-[#F3EAD8]/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0F5B4A] dark:bg-[#FFD60A] transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.round((inviteStats.count / Math.max(1, inviteStats.goal)) * 100))}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] opacity-80">
              <span>{c.account.inviteCountLabel}</span>
              <span className="num-ltr font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                +{inviteStats.totalPointsEarned} {c.pointsUnit}
              </span>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              className="num-ltr flex-1 h-9 px-3 rounded-[8px] bg-[#F3EAD8]/60 dark:bg-[#0A4237] text-xs"
            />
            <button
              type="button"
              onClick={handleCopyInvite}
              className="px-3.5 h-9 rounded-[8px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedInvite ? c.qr.copied : c.account.copyInvite}</span>
            </button>
          </div>
        </div>

        <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-3">
          <h3 className="text-base font-extrabold">{c.account.langSection}</h3>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={toggleLang}
              className="px-4 h-10 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold cursor-pointer"
            >
              {lang === 'ar' ? 'Switch to English (LTR)' : 'التبديل للعربية (RTL)'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="px-4 h-10 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
            >
              {theme === 'dark'
                ? lang === 'ar'
                  ? 'الوضع الفاتح'
                  : 'Light Mode'
                : lang === 'ar'
                  ? 'الوضع الداكن'
                  : 'Dark Mode'}
            </button>
          </div>
        </div>
      </div>

      {/* 5. One-click Permanent Account Deletion (Privacy requirement, Section 8) */}
      <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-red-300 dark:border-red-400/40 space-y-3">
        <h3 className="text-base font-extrabold text-red-700 dark:text-red-300">
          {c.account.deleteSection}
        </h3>
        <p className="text-xs opacity-85">{c.account.deleteDesc}</p>
        <button
          type="button"
          disabled={deleting}
          onClick={handlePermanentDelete}
          className="inline-flex items-center gap-2 px-5 h-10 rounded-[10px] bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
        >
          <Trash2 className="w-4 h-4" />
          <span>{deleting ? c.loading : c.account.deleteBtn}</span>
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 2. SUPPORT PAGE (/b/support)
// ============================================================================
export function SupportPage() {
  const { lang } = useApp();
  const c = getCitizenCopy(lang);

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSent(false);
    setSubmitting(true);
    try {
      await citizenApi.submitSupport({ subject: subject.trim(), message: message.trim() });
      setSubject('');
      setMessage('');
      setSent(true);
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 text-start max-w-4xl">
      <h2 className="text-2xl font-extrabold flex items-center gap-2">
        <HelpCircle className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
        <span>{c.support.title}</span>
      </h2>

      {/* Contact Us Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-4"
      >
        <h3 className="text-base font-extrabold">{c.support.contactTitle}</h3>
        {sent && (
          <p className="rounded-[10px] p-3 bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold">
            ✓ {c.support.sentOk}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs font-bold text-red-700 dark:text-[#FFD60A]">
            {error}
          </p>
        )}
        <div>
          <label htmlFor="sup-sub" className="block text-xs font-bold mb-1">
            {c.support.subject}
          </label>
          <input
            id="sup-sub"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full h-10 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
          />
        </div>
        <div>
          <label htmlFor="sup-msg" className="block text-xs font-bold mb-1">
            {c.support.message}
          </label>
          <textarea
            id="sup-msg"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full p-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="px-6 h-11 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer disabled:opacity-60"
        >
          {submitting ? c.loading : c.support.submit}
        </button>
      </form>

      {/* Terms & Conditions + Privacy Policy */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-2">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{c.support.termsTitle}</span>
          </h3>
          <p className="text-xs leading-relaxed opacity-85">{c.support.termsBody}</p>
        </section>

        <section className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-2">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{c.support.privacyTitle}</span>
          </h3>
          <p className="text-xs leading-relaxed opacity-85">{c.support.privacyBody}</p>
        </section>
      </div>
    </div>
  );
}
