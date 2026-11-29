import { Mail, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';
import { Link } from './Link';

export function Footer() {
  const { lang, t } = useApp();

  return (
    <footer className="relative z-[20] w-full bg-[#0A4237] text-[#F3EAD8] overflow-x-clip">
      <div className="container-fluid pt-8 pb-12 sm:pb-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-[#F3EAD8]/15">
          {/* Brand Block */}
          <div className="md:col-span-4 space-y-4 text-start">
            <Link to="/" className="inline-flex items-center">
              <BrandLogo
                variant="footer"
                onDarkSurface={true}
                showWordmark={true}
                showTagline={true}
                wordmarkTone="cream"
              />
            </Link>
            <p className="text-base text-[#F3EAD8]/90 max-w-sm leading-relaxed">
              {t.footer.summary}
            </p>
            <div className="flex flex-col gap-2 text-sm text-[#F3EAD8]/85 pt-1">
              <span className="inline-flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#FFD60A] shrink-0" aria-hidden="true" />
                <span>{lang === 'ar' ? 'القاهرة الكبرى، مصر' : 'Greater Cairo, Egypt'}</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#FFD60A] shrink-0" aria-hidden="true" />
                <bdi className="num-ltr">hello@mugawer.eg</bdi>
              </span>
            </div>
          </div>

          {/* Public Site Links */}
          <div className="md:col-span-3 text-start">
            <h3 className="font-heading text-sm font-bold text-[#FFD60A] mb-4">{t.footer.navTitle}</h3>
            <ul className="space-y-2.5 list-none m-0 p-0 text-sm">
              <li>
                <Link to="/" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.nav.home}
                </Link>
              </li>
              <li>
                <Link to="/about" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.nav.about}
                </Link>
              </li>
              <li>
                <Link to="/services" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.nav.services}
                </Link>
              </li>
              <li>
                <Link to="/store-preview" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.nav.storePreview}
                </Link>
              </li>
            </ul>
          </div>

          {/* Sections & Join */}
          <div className="md:col-span-3 text-start">
            <h3 className="font-heading text-sm font-bold text-[#FFD60A] mb-4">{t.footer.sectionsTitle}</h3>
            <ul className="space-y-2.5 list-none m-0 p-0 text-sm">
              <li>
                <Link to="/citizens" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.sections.citizens.title}
                </Link>
              </li>
              <li>
                <Link to="/register?role=business" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.sections.restaurants.title}
                </Link>
              </li>
              <li>
                <Link to="/register?role=collector" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.sections.collectors.title}
                </Link>
              </li>
              <li>
                <Link to="/apply-rider" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.footer.applyRider}
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal & Social */}
          <div className="md:col-span-2 text-start">
            <h3 className="font-heading text-sm font-bold text-[#FFD60A] mb-4">{t.footer.legalTitle}</h3>
            <ul className="space-y-2.5 list-none m-0 p-0 text-sm">
              <li>
                <Link to="/contact" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.footer.contact}
                </Link>
              </li>
              <li>
                <Link to="/legal/terms" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.footer.terms}
                </Link>
              </li>
              <li>
                <Link to="/legal/privacy" className="text-[#F3EAD8]/90 hover:text-[#FFD60A] transition-colors">
                  {t.footer.privacy}
                </Link>
              </li>
            </ul>

            <div className="mt-5 pt-4 border-t border-[#F3EAD8]/15">
              <p className="text-xs font-semibold text-[#F3EAD8]/85 mb-2">{t.footer.socialHeading}</p>
              <div className="flex items-center gap-3 text-xs font-ui">
                <a
                  href="#facebook"
                  onClick={(e) => e.preventDefault()}
                  aria-label="Facebook (demo link)"
                  className="text-[#F3EAD8]/85 hover:text-[#FFD60A] transition-colors"
                >
                  FB
                </a>
                <span aria-hidden="true" className="text-[#F3EAD8]/40">·</span>
                <a
                  href="#instagram"
                  onClick={(e) => e.preventDefault()}
                  aria-label="Instagram (demo link)"
                  className="text-[#F3EAD8]/85 hover:text-[#FFD60A] transition-colors"
                >
                  IG
                </a>
                <span aria-hidden="true" className="text-[#F3EAD8]/40">·</span>
                <a
                  href="#linkedin"
                  onClick={(e) => e.preventDefault()}
                  aria-label="LinkedIn (demo link)"
                  className="text-[#F3EAD8]/85 hover:text-[#FFD60A] transition-colors"
                >
                  IN
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Honesty & Commission Footnote */}
        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[#F3EAD8]/85">
          <div className="space-y-1 text-start">
            <p>{t.footer.demoFootnote}</p>
            <p>{t.common.commissionShort}</p>
          </div>
          <div className="text-start sm:text-end space-y-1 shrink-0">
            <p className="font-medium text-[#F3EAD8]">{t.footer.copyright}</p>
            <p className="text-xs text-[#F3EAD8]/80">{t.footer.creditNote}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
