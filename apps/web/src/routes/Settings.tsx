import { useEffect, useState } from 'react';
import { useLanguage } from '../components/LanguageProvider';
import { loadDistrictManifest } from '../data/loaders';

export default function Settings(): JSX.Element {
  const { language, setLanguage, t } = useLanguage();
  const [dataVersion, setDataVersion] = useState<string>('—');

  useEffect(() => {
    loadDistrictManifest().then((m) => {
      if (m) setDataVersion(`priors@${m.version} (${m.total_districts} districts)`);
      else setDataVersion('priors: not available');
    });
  }, []);

  const modelEnabled = import.meta.env.VITE_MODEL_ENABLED === 'true';

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('nav.settings')}</h1>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">{t('settings.lang')}</h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setLanguage('tr')}
            className={`btn ${language === 'tr' ? 'btn-primary' : 'btn-ghost'}`}
          >
            Türkçe
          </button>
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`btn ${language === 'en' ? 'btn-primary' : 'btn-ghost'}`}
          >
            English
          </button>
        </div>
      </section>

      <section className="card space-y-2">
        <h2 className="text-lg font-semibold">{t('settings.dataVersion')}</h2>
        <p className="text-sm text-white/80" data-testid="data-version">
          {dataVersion}
        </p>
      </section>

      <section className="card space-y-2">
        <h2 className="text-lg font-semibold">{t('settings.modelFlag')}</h2>
        <p className="text-sm text-white/80" data-testid="model-flag">
          VITE_MODEL_ENABLED = {String(modelEnabled)}
        </p>
      </section>
    </div>
  );
}
