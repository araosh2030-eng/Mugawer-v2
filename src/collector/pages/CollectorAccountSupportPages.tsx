import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Send,
  Settings,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { CollectorOrgKind } from '../../config/collectorConfig';
import { useCitizenAuth } from '../../citizen/CitizenAuthContext';
import { collectorApi, getFriendlyApiError } from '../api';
import { useCollector } from '../CollectorContext';
import { getCollectorCopy } from '../collectorI18n';

export function CollectorAccountPage() {
  const { lang, navigate } = useApp();
  const { logout } = useCitizenAuth();
  const { org, setOrg, refreshAll } = useCollector();
  const c = getCollectorCopy(lang);

  const [orgName, setOrgName] = useState(org?.orgName ?? '');
  const [kind, setKind] = useState<CollectorOrgKind>(org?.kind ?? 'company');
  const [responsibleName, setResponsibleName] = useState(org?.responsibleName ?? '');
  const [commercialRegister, setCommercialRegister] = useState(org?.commercialRegister ?? '');
  const [address, setAddress] = useState(org?.address ?? '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await collectorApi.updateAccount({
        orgName: orgName.trim(),
        kind,
        responsibleName: responsibleName.trim(),
        commercialRegister: commercialRegister.trim(),
        address: address.trim(),
        language: lang,
      });
      setOrg(res.org);
      setMsg(c.account.savedSuccess);
      await refreshAll();
    } catch (error) {
      setErr(getFriendlyApiError(error, lang));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPass(true);
    setMsg(null);
    setErr(null);
    try {
      await collectorApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMsg(c.account.passwordSuccess);
    } catch (error) {
      setErr(getFriendlyApiError(error, lang));
    } finally {
      setSavingPass(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setErr(null);
    try {
      await collectorApi.deleteAccount();
      await logout();
      navigate('/');
    } catch (error) {
      setErr(getFriendlyApiError(error, lang));
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5 text-start">
      <h1 className="font-heading text-2xl font-bold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-2">
        <Settings className="w-6 h-6" aria-hidden="true" />
        <span>{c.account.title}</span>
      </h1>

      {msg && (
        <div
          role="status"
          className="rounded-[14px] p-3.5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border-2 border-[#0F5B4A] flex items-center gap-2 text-sm font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{msg}</span>
        </div>
      )}

      {err && (
        <div
          role="alert"
          className="rounded-[14px] p-3.5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border-2 border-[#0F5B4A] text-sm font-bold text-[#12352C] dark:text-[#FFD60A]"
        >
          {err}
        </div>
      )}

      {/* Organisation Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
            {c.account.profileSection}
          </h2>
          <span className="px-2.5 py-1 rounded-[8px] bg-[#0F5B4A] text-[#FFD60A] text-[11px] font-extrabold">
            {c.account.monthlyFeeNote}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="acc-org-name" className="block text-xs font-extrabold mb-1.5">
              {c.account.orgNameLabel}
            </label>
            <input
              id="acc-org-name"
              type="text"
              required
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
            />
          </div>

          <div>
            <label htmlFor="acc-kind" className="block text-xs font-extrabold mb-1.5">
              {c.account.orgKindLabel}
            </label>
            <select
              id="acc-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as CollectorOrgKind)}
              className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm font-bold"
            >
              <option value="company">{c.orgKinds.company}</option>
              <option value="shop">{c.orgKinds.shop}</option>
            </select>
          </div>

          <div>
            <label htmlFor="acc-resp" className="block text-xs font-extrabold mb-1.5">
              {c.account.responsibleLabel}
            </label>
            <input
              id="acc-resp"
              type="text"
              required
              value={responsibleName}
              onChange={(e) => setResponsibleName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
            />
          </div>

          <div>
            <label htmlFor="acc-cr" className="block text-xs font-extrabold mb-1.5">
              {c.account.commercialRegLabel}
            </label>
            <input
              id="acc-cr"
              type="text"
              value={commercialRegister}
              onChange={(e) => setCommercialRegister(e.target.value)}
              className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="acc-addr" className="block text-xs font-extrabold mb-1.5">
              {c.account.addressLabel}
            </label>
            <input
              id="acc-addr"
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="h-11 px-6 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold cursor-pointer disabled:opacity-60"
        >
          {savingProfile ? '...' : c.save}
        </button>
      </form>

      {/* Password Form */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-1.5">
            <KeyRound className="w-4 h-4" />
            <span>{c.account.passwordSection}</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowPass((p) => !p)}
            className="text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A] inline-flex items-center gap-1 cursor-pointer"
          >
            {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span>{showPass ? (c.isAr ? 'إخفاء' : 'Hide') : c.isAr ? 'إظهار' : 'Show'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="pw-cur" className="block text-xs font-extrabold mb-1.5">
              {c.account.currentPassword}
            </label>
            <input
              id="pw-cur"
              type={showPass ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
            />
          </div>
          <div>
            <label htmlFor="pw-new" className="block text-xs font-extrabold mb-1.5">
              {c.account.newPassword}
            </label>
            <input
              id="pw-new"
              type={showPass ? 'text' : 'password'}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
            />
          </div>
          <div>
            <label htmlFor="pw-conf" className="block text-xs font-extrabold mb-1.5">
              {c.account.confirmPassword}
            </label>
            <input
              id="pw-conf"
              type={showPass ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPass}
          className="h-11 px-6 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold cursor-pointer disabled:opacity-60"
        >
          {savingPass ? '...' : c.account.passwordSection}
        </button>
      </form>

      {/* One-Tap Delete Account */}
      <section className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border-2 border-[#0F5B4A]/35 space-y-3">
        <h2 className="font-heading text-base font-bold text-[#12352C] dark:text-[#FFD60A] flex items-center gap-2">
          <AlertTriangle className="w-5 h-5" />
          <span>{c.account.dangerSection}</span>
        </h2>
        <p className="text-xs opacity-85">{c.account.dangerWarning}</p>

        {!confirmDeleteOpen ? (
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="h-11 px-4 rounded-[12px] border-2 border-[#0F5B4A] text-[#12352C] dark:text-[#FFD60A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>{c.account.deleteBtn}</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleDeleteAccount()}
              disabled={deleting}
              className="h-11 px-5 rounded-[12px] bg-[#12352C] text-[#FFD60A] text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {deleting ? '...' : c.isAr ? 'تأكيد الحذف النهائي الآن' : 'Confirm Permanent Deletion'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              className="h-11 px-4 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
            >
              {c.cancel}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

export function CollectorSupportPage() {
  const { lang } = useApp();
  const c = getCollectorCopy(lang);

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    setSent(false);
    try {
      await collectorApi.submitSupport({ subject: subject.trim(), message: message.trim() });
      setSent(true);
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5 text-start">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-2">
          <HelpCircle className="w-6 h-6" aria-hidden="true" />
          <span>{c.support.title}</span>
        </h1>
        <p className="text-sm opacity-80 mt-1">{c.support.subtitle}</p>
      </div>

      {sent && (
        <div
          role="status"
          className="rounded-[14px] p-4 bg-[#FBF6EA] dark:bg-[#0D4D3F] border-2 border-[#0F5B4A] flex items-center gap-2 text-sm font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.support.sentSuccess}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[14px] p-3.5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border-2 border-[#0F5B4A] text-sm font-bold"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] space-y-4"
      >
        <div>
          <label htmlFor="sup-subj" className="block text-xs font-extrabold mb-1.5">
            {c.support.subjectLabel} *
          </label>
          <input
            id="sup-subj"
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
          />
        </div>
        <div>
          <label htmlFor="sup-msg" className="block text-xs font-extrabold mb-1.5">
            {c.support.messageLabel} *
          </label>
          <textarea
            id="sup-msg"
            rows={5}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full p-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={sending}
          className="h-12 px-6 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Send className="w-4 h-4" />
          <span>{sending ? '...' : c.support.submitBtn}</span>
        </button>
      </form>
    </div>
  );
}
