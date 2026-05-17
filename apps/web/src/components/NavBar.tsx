import { Link, useLocation } from 'react-router-dom';
import { useLanguage } from './LanguageProvider';

export default function NavBar(): JSX.Element {
  const { language, setLanguage, t } = useLanguage();
  const location = useLocation();
  const isHome = location.pathname === '/';

  return (
    <header className="bg-black/40 border-b border-white/10">
      <div className="mx-auto w-full max-w-6xl px-4 py-3 flex items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-2 font-bold text-lg">
          <span className="text-brand">72</span>Saat
        </Link>
        <div className="flex items-center gap-2">
          <Link to="/demo" className="btn btn-ghost text-sm">
            Proof
          </Link>
          {!isHome && (
            <Link to="/" className="btn btn-ghost text-sm">
              {t('nav.home')}
            </Link>
          )}
          <Link to="/settings" className="btn btn-ghost text-sm">
            {t('nav.settings')}
          </Link>
          <button
            type="button"
            className="pill"
            aria-label="Toggle language"
            onClick={() => setLanguage(language === 'tr' ? 'en' : 'tr')}
          >
            {language.toUpperCase()}
          </button>
        </div>
      </div>
    </header>
  );
}
