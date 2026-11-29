import { Check } from 'lucide-react';
import { useApp } from '../context/AppContext';

export type AccountRole = 'citizen' | 'business' | 'collector';

interface RoleChooserProps {
  role: AccountRole;
  onRoleChange: (role: AccountRole) => void;
}

export function RoleChooser({ role, onRoleChange }: RoleChooserProps) {
  const { t, lang } = useApp();
  const isAr = lang !== 'en';

  const roles: Array<{
    key: AccountRole;
    title: string;
    desc: string;
  }> = [
    {
      key: 'citizen',
      title: t.auth.roleCitizenTitle,
      desc: t.auth.roleCitizenDesc,
    },
    {
      key: 'business',
      title: t.auth.roleBusinessTitle,
      desc: t.auth.roleBusinessDesc,
    },
    {
      key: 'collector',
      title: isAr ? 'شركة جمع وتدوير / محل خامات' : 'Collection Company / Shop',
      desc: isAr
        ? 'لشركات الجمع والتدوير ومحلات الخامات لإدارة المناطق وطاقم السائقين والمركبات.'
        : 'For recycling companies and collection shops dispatching drivers and vehicles.',
    },
  ];

  return (
    <div className="space-y-2.5" role="radiogroup" aria-label={t.auth.stepRoleLabel}>
      {roles.map((item) => {
        const selected = role === item.key;
        return (
          <button
            key={item.key}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onRoleChange(item.key)}
            className={`btn-interactive w-full rounded-md px-4 py-3.5 text-start cursor-pointer border-2 flex items-start justify-between gap-4 ${
              selected
                ? 'border-primary dark:border-accent bg-primary dark:bg-emerald-deep text-secondary'
                : 'border-ink/15 dark:border-secondary/20 bg-secondary/55 dark:bg-dark-surface text-ink dark:text-secondary hover:border-primary/50'
            }`}
          >
            <div>
              <div className="font-semibold text-base mb-0.5">{item.title}</div>
              <p
                className={`text-sm leading-relaxed ${
                  selected ? 'text-[#F3EAD8]/90' : 'text-[#12352C]/85 dark:text-[#F3EAD8]/85'
                }`}
              >
                {item.desc}
              </p>
            </div>
            <span
              aria-hidden="true"
              className={`mt-1 w-5 h-5 rounded-[999px] inline-flex items-center justify-center shrink-0 border ${
                selected
                  ? 'bg-[#FFD60A] border-[#FFD60A] text-[#12352C]'
                  : 'border-[#12352C]/35 dark:border-[#F3EAD8]/40'
              }`}
            >
              {selected && <Check className="w-3.5 h-3.5" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

