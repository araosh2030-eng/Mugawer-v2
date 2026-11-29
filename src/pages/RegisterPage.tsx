import { useEffect, useState } from 'react';
import { Mail, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RoleChooser, type AccountRole } from '../components/RoleChooser';
import { Link } from '../components/Link';
import { SectionTransition } from '../components/SectionTransition';
import { MotionCard } from '../components/MotionPrimitives';
import { CitizenRegisterWizard } from '../citizen/components/CitizenRegisterWizard';
import { BusinessRegisterWizard } from '../business/components/BusinessRegisterWizard';
import { CollectorRegisterWizard } from '../collector/components/CollectorRegisterWizard';

export function RegisterPage() {
  const { t, searchParams } = useApp();

  const initialRoleParam = searchParams.get('role');
  const initialMethodParam = searchParams.get('method');
  const resolvedInitialRole: AccountRole =
    initialRoleParam === 'business' || initialRoleParam === 'collector'
      ? initialRoleParam
      : 'citizen';

  const [method, setMethod] = useState<'phone' | 'email' | 'google'>(
    initialMethodParam === 'email' || initialMethodParam === 'google' ? initialMethodParam : 'phone'
  );
  const [role, setRole] = useState<AccountRole>(resolvedInitialRole);

  useEffect(() => {
    if (
      initialRoleParam === 'citizen' ||
      initialRoleParam === 'business' ||
      initialRoleParam === 'collector'
    ) {
      setRole(initialRoleParam);
    }
  }, [initialRoleParam]);

  useEffect(() => {
    if (
      initialMethodParam === 'phone' ||
      initialMethodParam === 'email' ||
      initialMethodParam === 'google'
    ) {
      setMethod(initialMethodParam);
    }
  }, [initialMethodParam]);

  return (
    <div>
      <section className="min-h-[82vh] bg-primary dark:bg-emerald-deep text-secondary pt-28 sm:pt-32 pb-12">
        <div className="max-w-[820px] mx-auto px-4 sm:px-6">
          <MotionCard
            as="div"
            interactive={false}
            float={false}
            className="rounded-lg p-6 sm:p-8 bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/10 dark:border-secondary/15 text-start"
          >
            <h1 className="type-h1 mb-2">{t.auth.registerHeading}</h1>
            <p className="text-base text-[#12352C]/85 dark:text-[#F3EAD8]/85 mb-6">
              {t.auth.registerSubheading}
            </p>

            <div className="space-y-6">
              {/* Step 1: Signup method */}
              <div>
                <p className="text-sm font-bold mb-2.5">{t.auth.stepMethodLabel}</p>
                <div className="grid grid-cols-3 gap-2 p-1 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237]">
                  <button
                    type="button"
                    onClick={() => setMethod('phone')}
                    aria-pressed={method === 'phone'}
                    className={`h-10 rounded-[8px] inline-flex items-center justify-center gap-1.5 text-sm font-semibold cursor-pointer transition-colors ${
                      method === 'phone'
                        ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                        : 'text-[#12352C] dark:text-[#F3EAD8]/90'
                    }`}
                  >
                    <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t.auth.tabPhone}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethod('email')}
                    aria-pressed={method === 'email'}
                    className={`h-10 rounded-[8px] inline-flex items-center justify-center gap-1.5 text-sm font-semibold cursor-pointer transition-colors ${
                      method === 'email'
                        ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                        : 'text-[#12352C] dark:text-[#F3EAD8]/90'
                    }`}
                  >
                    <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t.auth.tabEmail}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethod('google')}
                    aria-pressed={method === 'google'}
                    className={`h-10 rounded-[8px] inline-flex items-center justify-center text-sm font-semibold cursor-pointer transition-colors ${
                      method === 'google'
                        ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                        : 'text-[#12352C] dark:text-[#F3EAD8]/90'
                    }`}
                  >
                    Google
                  </button>
                </div>
              </div>

              {/* Step 2: Role Chooser */}
              <div>
                <p className="text-sm font-bold mb-2.5">{t.auth.stepRoleLabel}</p>
                <RoleChooser role={role} onRoleChange={setRole} />
              </div>

              {role === 'citizen' ? (
                <CitizenRegisterWizard initialMethod={method} />
              ) : role === 'business' ? (
                <BusinessRegisterWizard initialMethod={method} />
              ) : (
                <CollectorRegisterWizard initialMethod={method} />
              )}
            </div>

            <p className="mt-6 text-base text-start text-ink/85 dark:text-secondary/90">
              {t.auth.hasAccountPrompt}{' '}
              <Link to="/login" className="font-bold text-primary dark:text-accent underline">
                {t.auth.goToLogin}
              </Link>
            </p>
          </MotionCard>
        </div>
      </section>

      <SectionTransition from="emerald" to="footer" variant={1} />
    </div>
  );
}

