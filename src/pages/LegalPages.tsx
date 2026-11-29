import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SectionTransition } from '../components/SectionTransition';
import { MotionCard, Reveal } from '../components/MotionPrimitives';

export function TermsPage() {
  const { t } = useApp();

  return (
    <div>
      <section className="bg-[#0F5B4A] dark:bg-[#0A4237] text-[#F3EAD8] pt-28 sm:pt-32 pb-10">
        <div className="max-w-[900px] mx-auto px-4 sm:px-6 text-start space-y-2">
          <h1 className="type-display text-[#FFFFFF]">{t.legal.termsHeading}</h1>
          <p className="text-sm font-medium text-[#FFD60A]">{t.legal.termsUpdated}</p>
        </div>
      </section>

      <SectionTransition from="emerald" to="cream" variant={0} />

      <section className="py-10 sm:py-14 bg-secondary dark:bg-dark-surface text-ink dark:text-secondary">
        <div className="max-w-[900px] mx-auto px-4 sm:px-6 space-y-5">
          {t.legal.termsSections.map((sec, idx) => (
            <MotionCard
              key={sec.title}
              as="article"
              staggerIndex={idx}
              className="rounded-lg p-6 sm:p-7 bg-white dark:bg-dark-card border border-ink/10 dark:border-secondary/15 text-start space-y-2"
            >
              <h2 className="type-h2 text-ink dark:text-secondary">{sec.title}</h2>
              <p className="text-base text-ink/85 dark:text-secondary/90 leading-relaxed">
                {sec.body}
              </p>
            </MotionCard>
          ))}
        </div>
      </section>

      <SectionTransition from="cream" to="footer" variant={1} />
    </div>
  );
}

export function PrivacyPage() {
  const { t } = useApp();

  return (
    <div>
      <section className="bg-[#0F5B4A] dark:bg-[#0A4237] text-[#F3EAD8] pt-28 sm:pt-32 pb-10">
        <div className="max-w-[900px] mx-auto px-4 sm:px-6 text-start space-y-2">
          <h1 className="type-display text-[#FFFFFF]">{t.legal.privacyHeading}</h1>
          <p className="text-sm font-medium text-[#FFD60A]">{t.legal.privacyUpdated}</p>
        </div>
      </section>

      <SectionTransition from="emerald" to="cream" variant={1} />

      <section className="py-10 sm:py-14 bg-secondary dark:bg-dark-surface text-ink dark:text-secondary">
        <div className="max-w-[900px] mx-auto px-4 sm:px-6 space-y-5">
          {t.legal.privacySections.map((sec, idx) => (
            <MotionCard
              key={sec.title}
              as="article"
              staggerIndex={idx}
              className="rounded-lg p-6 sm:p-7 bg-white dark:bg-dark-card border border-ink/10 dark:border-secondary/15 text-start space-y-2"
            >
              <h2 className="type-h2 text-ink dark:text-secondary">{sec.title}</h2>
              <p className="text-base text-ink/85 dark:text-secondary/90 leading-relaxed">
                {sec.body}
              </p>
            </MotionCard>
          ))}
        </div>
      </section>

      <SectionTransition from="cream" to="footer" variant={2} />
    </div>
  );
}

export function ContactPage() {
  const { t } = useApp();
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [hasError, setHasError] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || contact.trim().length < 4 || message.trim().length < 5) {
      setHasError(true);
      return;
    }
    setHasError(false);
    setSent(true);
  };

  return (
    <div>
      <section className="bg-primary dark:bg-emerald-deep text-secondary pt-28 sm:pt-32 pb-10">
        <Reveal className="max-w-[780px] mx-auto px-4 sm:px-6 text-start space-y-3">
          <h1 className="type-display text-white">{t.legal.contactHeading}</h1>
          <p className="text-base text-secondary/90">{t.legal.contactSubheading}</p>
        </Reveal>
      </section>

      <SectionTransition from="emerald" to="cream" variant={2} />

      <section className="py-10 sm:py-14 bg-secondary dark:bg-dark-surface text-ink dark:text-secondary">
        <div className="max-w-[780px] mx-auto px-4 sm:px-6">
          <MotionCard
            as="div"
            interactive={false}
            className="rounded-lg p-6 sm:p-8 bg-white dark:bg-dark-card border border-ink/10 dark:border-secondary/15 text-start"
          >
            {sent ? (
              <div className="space-y-4 py-4">
                <CheckCircle2 className="w-8 h-8 text-[#0F5B4A] dark:text-[#FFD60A]" aria-hidden="true" />
                <p className="text-base font-semibold">{t.legal.contactSuccess}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setName('');
                    setContact('');
                    setMessage('');
                  }}
                  className="py-2.5 px-5 rounded-[14px] bg-[#FFD60A] text-[#12352C] text-sm font-bold cursor-pointer"
                >
                  {t.auth.resetDemo}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div>
                  <label htmlFor="contact-name" className="block text-sm font-semibold mb-1.5">
                    {t.legal.contactName}
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                  />
                </div>
                <div>
                  <label htmlFor="contact-info" className="block text-sm font-semibold mb-1.5">
                    {t.legal.contactPhoneOrEmail}
                  </label>
                  <input
                    id="contact-info"
                    type="text"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                  />
                </div>
                <div>
                  <label htmlFor="contact-message" className="block text-sm font-semibold mb-1.5">
                    {t.legal.contactMessage}
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full p-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                  />
                </div>
                {hasError && (
                  <p role="alert" className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {t.legal.contactError}
                  </p>
                )}
                <button
                  type="submit"
                  className="btn-interactive h-12 px-6 rounded-md bg-accent hover:bg-accent-hover text-ink text-base font-bold cursor-pointer"
                >
                  {t.legal.contactSubmit}
                </button>
              </form>
            )}
          </MotionCard>
        </div>
      </section>

      <SectionTransition from="cream" to="footer" variant={0} />
    </div>
  );
}
