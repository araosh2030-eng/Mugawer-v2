import React, { useState } from 'react';
import { Check, CheckCircle2, Info } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { validateRiderForm } from '../utils/calculations';
import { Link } from '../components/Link';
import { SectionTransition } from '../components/SectionTransition';
import { MotionCard, Reveal } from '../components/MotionPrimitives';

export function ApplyRiderPage() {
  const { t } = useApp();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [governorate, setGovernorate] = useState('');
  const [area, setArea] = useState('');
  const [vehicleType, setVehicleType] = useState<'tricycle' | 'car' | 'pickup' | ''>('tricycle');
  const [notes, setNotes] = useState('');
  const [acceptedSubscriptionNote, setAcceptedSubscriptionNote] = useState(false);

  const [errors, setErrors] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = validateRiderForm({
      fullName,
      phone,
      governorate,
      area,
      vehicleType,
      acceptedSubscriptionNote,
    });
    setErrors(nextErrors);
    if (nextErrors.length > 0) return;
    setSubmitted(true);
  };

  return (
    <div>
      {/* Header */}
      <section className="bg-primary dark:bg-emerald-deep text-secondary pt-28 sm:pt-32 pb-10 sm:pb-14">
        <Reveal className="max-w-[1100px] mx-auto px-4 sm:px-6 text-start space-y-4">
          <h1 className="type-display text-white">{t.riderPage.heading}</h1>
          <p className="text-base sm:text-lg text-secondary/90 max-w-2xl">
            {t.riderPage.subheading}
          </p>
        </Reveal>
      </section>

      <SectionTransition from="emerald" to="cream" variant={0} />

      <section className="py-10 sm:py-14 bg-secondary dark:bg-dark-surface text-ink dark:text-secondary">
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Info & Indicative ~50 EGP Subscription Callout */}
          <div className="lg:col-span-5 space-y-5 text-start">
            <MotionCard
              as="div"
              staggerIndex={0}
              className="rounded-lg p-6 sm:p-7 bg-primary dark:bg-emerald-deep text-secondary space-y-3"
            >
              <h2 className="type-h2 text-accent">{t.riderPage.subscriptionNoticeTitle}</h2>
              <p className="text-base text-secondary/90 leading-relaxed">
                {t.riderPage.subscriptionNoticeBody}
              </p>
            </MotionCard>

            <MotionCard
              as="div"
              staggerIndex={1}
              className="rounded-lg p-6 sm:p-7 bg-white dark:bg-dark-card border border-ink/10 dark:border-secondary/15 space-y-4"
            >
              <h3 className="text-lg font-semibold text-ink dark:text-secondary">
                {t.riderPage.perksHeading}
              </h3>
              <ul className="space-y-3 list-none m-0 p-0">
                {t.riderPage.perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-2.5 text-base text-ink dark:text-secondary">
                    <Check className="w-4 h-4 text-primary dark:text-accent mt-1.5 shrink-0" aria-hidden="true" />
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </MotionCard>
          </div>

          {/* Application Form */}
          <MotionCard
            as="div"
            staggerIndex={2}
            interactive={false}
            className="lg:col-span-7 rounded-lg p-6 sm:p-8 bg-white dark:bg-dark-card border border-ink/10 dark:border-secondary/15 text-start"
          >
            {submitted ? (
              <div className="py-6 space-y-4">
                <CheckCircle2 className="w-8 h-8 text-[#0F5B4A] dark:text-[#FFD60A]" aria-hidden="true" />
                <h2 className="type-h1">{t.riderPage.successTitle}</h2>
                <p className="text-base text-[#12352C]/85 dark:text-[#F3EAD8]/90">
                  {t.riderPage.successBody}
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setFullName('');
                      setPhone('');
                      setGovernorate('');
                      setArea('');
                      setNotes('');
                      setAcceptedSubscriptionNote(false);
                    }}
                    className="py-2.5 px-5 rounded-[14px] bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-semibold cursor-pointer"
                  >
                    {t.auth.resetDemo}
                  </button>
                  <Link
                    to="/"
                    className="py-2.5 px-5 rounded-[14px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-bold"
                  >
                    {t.common.backHome}
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 mb-5">
                  <h2 className="type-h2">{t.riderPage.formHeading}</h2>
                  <span className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {t.common.demoShort}
                  </span>
                </div>

                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="rider-name" className="block text-sm font-semibold mb-1.5">
                        {t.riderPage.fullNameLabel}
                      </label>
                      <input
                        id="rider-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={t.riderPage.fullNamePlaceholder}
                        aria-invalid={errors.includes('fullName')}
                        className="w-full h-11 px-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                      />
                      {errors.includes('fullName') && (
                        <p role="alert" className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-1">
                          {t.riderPage.errors.fullName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="rider-phone" className="block text-sm font-semibold mb-1.5">
                        {t.riderPage.phoneLabel}
                      </label>
                      <input
                        id="rider-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={t.riderPage.phonePlaceholder}
                        aria-invalid={errors.includes('phone')}
                        className="num-ltr w-full h-11 px-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                      />
                      {errors.includes('phone') && (
                        <p role="alert" className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-1">
                          {t.riderPage.errors.phone}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="rider-gov" className="block text-sm font-semibold mb-1.5">
                        {t.riderPage.governorateLabel}
                      </label>
                      <input
                        id="rider-gov"
                        type="text"
                        value={governorate}
                        onChange={(e) => setGovernorate(e.target.value)}
                        placeholder={t.riderPage.governoratePlaceholder}
                        aria-invalid={errors.includes('governorate')}
                        className="w-full h-11 px-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                      />
                      {errors.includes('governorate') && (
                        <p role="alert" className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-1">
                          {t.riderPage.errors.governorate}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="rider-area" className="block text-sm font-semibold mb-1.5">
                        {t.riderPage.areaLabel}
                      </label>
                      <input
                        id="rider-area"
                        type="text"
                        value={area}
                        onChange={(e) => setArea(e.target.value)}
                        placeholder={t.riderPage.areaPlaceholder}
                        aria-invalid={errors.includes('area')}
                        className="w-full h-11 px-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                      />
                      {errors.includes('area') && (
                        <p role="alert" className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-1">
                          {t.riderPage.errors.area}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="rider-vehicle" className="block text-sm font-semibold mb-1.5">
                      {t.riderPage.vehicleLabel}
                    </label>
                    <select
                      id="rider-vehicle"
                      value={vehicleType}
                      onChange={(e) =>
                        setVehicleType(e.target.value as 'tricycle' | 'car' | 'pickup' | '')
                      }
                      aria-invalid={errors.includes('vehicleType')}
                      className="w-full h-11 px-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                    >
                      <option value="tricycle">{t.riderPage.vehicleOptions.tricycle}</option>
                      <option value="car">{t.riderPage.vehicleOptions.car}</option>
                      <option value="pickup">{t.riderPage.vehicleOptions.pickup}</option>
                    </select>
                    {errors.includes('vehicleType') && (
                      <p role="alert" className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-1">
                        {t.riderPage.errors.vehicleType}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="rider-notes" className="block text-sm font-semibold mb-1.5">
                      {t.riderPage.notesLabel}
                    </label>
                    <textarea
                      id="rider-notes"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={t.riderPage.notesPlaceholder}
                      className="w-full p-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                    />
                  </div>

                  <div className="rounded-[8px] p-4 bg-[#F3EAD8] dark:bg-[#0A4237]">
                    <label className="flex items-start gap-3 cursor-pointer text-sm sm:text-base">
                      <input
                        type="checkbox"
                        checked={acceptedSubscriptionNote}
                        onChange={(e) => setAcceptedSubscriptionNote(e.target.checked)}
                        className="mt-1 w-4 h-4 accent-[#0F5B4A] cursor-pointer shrink-0"
                      />
                      <span>{t.riderPage.acceptSubLabel}</span>
                    </label>
                    {errors.includes('acceptedSubscriptionNote') && (
                      <p role="alert" className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-2 flex items-center gap-1.5">
                        <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{t.riderPage.errors.acceptedSubscriptionNote}</span>
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="btn-interactive w-full h-12 rounded-md bg-accent hover:bg-accent-hover text-ink text-base font-bold cursor-pointer"
                  >
                    {t.riderPage.submitCta}
                  </button>
                </form>
              </>
            )}
          </MotionCard>
        </div>
      </section>

      <SectionTransition from="cream" to="footer" variant={1} />
    </div>
  );
}
