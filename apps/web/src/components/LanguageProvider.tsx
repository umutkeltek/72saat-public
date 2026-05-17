import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Language } from '@72saat/contracts';

const STORAGE_KEY = '72saat.language';

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: keyof typeof STRINGS, vars?: Record<string, string>) => string;
}

// Minimal i18n bundle. Keep keys flat for easy Grep + type safety.
const STRINGS = {
  'app.title': { tr: '72Saat', en: '72Saat' },
  'nav.home': { tr: 'Ana ekran', en: 'Home' },
  'nav.settings': { tr: 'Ayarlar', en: 'Settings' },
  'home.heading': { tr: 'Ne yapmak istiyorsunuz?', en: 'What do you want to do?' },
  'home.prepare.title': { tr: 'Hazırlan', en: 'Prepare' },
  'home.prepare.desc': {
    tr: 'Hanenizi, çıkış yollarınızı ve kitinizi planlayın.',
    en: 'Plan your household, exit routes, and kit.',
  },
  'home.shock.title': { tr: 'Deprem oldu', en: 'Earthquake happened' },
  'home.shock.desc': {
    tr: 'Sarsıntı sırasında / hemen sonrasında ne yapmalı.',
    en: 'What to do during / right after shaking.',
  },
  'home.packet.title': { tr: 'Durumu Paylaş', en: 'Share Status' },
  'home.packet.desc': {
    tr: 'Durum paketi oluşturun, dışa aktarın.',
    en: 'Create and export a status packet.',
  },
  'home.coord.title': { tr: 'Koordinatör', en: 'Coordinator' },
  'home.coord.desc': {
    tr: 'Paketleri alın, öncelik sırasıyla görün.',
    en: 'Import packets, see them prioritized.',
  },
  'home.model.enabled': {
    tr: 'Model açık (gerektiğinde fallback\'e düşer)',
    en: 'Model enabled (falls back when needed)',
  },
  'home.model.disabled': {
    tr: 'Model kapalı — statik güvenlik rehberleri kullanılacak',
    en: 'Model disabled — static safety guidance will be used',
  },
  'card.fallback_banner': {
    tr: 'Bu kart statik güvenlik rehberidir.',
    en: 'This card is static safety guidance.',
  },
  'card.why_chosen': { tr: 'Neden bu kart?', en: 'Why this card?' },
  'card.observed': { tr: 'Gözlenen', en: 'Observed' },
  'card.prior': { tr: 'Önsel endişeler', en: 'Prior-based concerns' },
  'card.unknown': { tr: 'Bilinmeyenler', en: 'Unknowns' },
  'card.steps': { tr: 'Adımlar', en: 'Steps' },
  'card.warnings': { tr: 'Uyarılar', en: 'Warnings' },
  'card.sources': { tr: 'Kaynaklar', en: 'Sources' },
  'card.boundary': { tr: 'Sınır notu', en: 'Boundary note' },
  'card.missing': {
    tr: 'Kart henüz hazırlanmadı.',
    en: 'Card not yet prepared.',
  },
  'settings.lang': { tr: 'Dil', en: 'Language' },
  'settings.dataVersion': { tr: 'Veri sürümü', en: 'Data version' },
  'settings.modelFlag': { tr: 'Model etkin mi?', en: 'Model enabled?' },
  'common.save': { tr: 'Kaydet', en: 'Save' },
  'common.back': { tr: 'Geri', en: 'Back' },
  'common.unknown': { tr: 'bilinmiyor', en: 'unknown' },
  'common.no': { tr: 'Hayır', en: 'No' },
  'common.yes': { tr: 'Evet', en: 'Yes' },
  'prepare.title': { tr: 'Hane profili', en: 'Household profile' },
  'prepare.desc': {
    tr: 'Sakin zamanda giriniz; acil durumda hazır olur.',
    en: 'Enter in calm time; ready when it counts.',
  },
  'prepare.household_code': { tr: 'Hane kodu', en: 'Household code' },
  'prepare.home_district': { tr: 'Ev ilçesi', en: 'Home district' },
  'prepare.unit': { tr: 'Daire', en: 'Unit' },
  'prepare.floor': { tr: 'Kat', en: 'Floor' },
  'prepare.members': { tr: 'Hane bireyleri', en: 'Household members' },
  'prepare.add_member': { tr: '+ Birey ekle', en: '+ Add member' },
  'prepare.contacts': { tr: 'Acil kontaklar', en: 'Emergency contacts' },
  'prepare.add_contact': { tr: '+ Kontak ekle', en: '+ Add contact' },
  'prepare.assembly': { tr: 'Toplanma alanı (önbellek)', en: 'Assembly area (cached)' },
  'prepare.meeting_points': { tr: 'Buluşma noktaları', en: 'Meeting points' },
  'prepare.exit_routes': { tr: 'Çıkış güzergâhları', en: 'Exit routes' },
  'prepare.utility_shutoff': { tr: 'Servis kapatma notları', en: 'Utility shutoff notes' },
  'prepare.kit': { tr: 'Acil kit kontrol listesi', en: 'Emergency kit checklist' },
  'prepare.saved': { tr: 'Kaydedildi.', en: 'Saved.' },
  'shock.title': { tr: 'Deprem modu — hızlı triyaj', en: 'Shock mode — quick triage' },
  'shock.phase.during_shaking': {
    tr: 'Sarsıntı ŞU AN oluyor',
    en: 'Shaking is happening NOW',
  },
  'shock.phase.first_10_minutes': {
    tr: 'Sarsıntı yeni bitti (ilk 10 dk)',
    en: 'Shaking just stopped (first 10 min)',
  },
  'shock.phase.aftershock_update': {
    tr: 'Artçı / güncelleme',
    en: 'Aftershock / update',
  },
  'shock.hazard.gas': { tr: 'Gaz kokusu var', en: 'Gas smell' },
  'shock.hazard.fire': { tr: 'Yangın var', en: 'Fire' },
  'shock.hazard.blocked_exit': { tr: 'Çıkış kapalı', en: 'Blocked exit' },
  'shock.create_packet_cta': {
    tr: 'Durum paketi oluştur',
    en: 'Create status packet',
  },
  'packet.title': { tr: 'Durum paketleri', en: 'Status packets' },
  'packet.new': { tr: 'Yeni paket', en: 'New packet' },
  'packet.export': { tr: 'JSON dışa aktar', en: 'Export JSON' },
  'packet.import': { tr: 'JSON içe aktar', en: 'Import JSON' },
  'packet.qr': { tr: 'QR özeti', en: 'QR summary' },
  'packet.history': { tr: 'Sürüm geçmişi', en: 'Version history' },
  'coord.title': { tr: 'Koordinatör triyaj', en: 'Coordinator triage' },
  'coord.import_packet': { tr: 'Paket yükle', en: 'Import packet' },
  'coord.empty': {
    tr: 'Henüz paket yok. JSON yapıştırın veya dosya yükleyin.',
    en: 'No packets yet. Paste JSON or upload a file.',
  },
  'coord.top_needs': { tr: 'En önemli ihtiyaçlar', en: 'Top needs' },
  'coord.followup.new': { tr: 'Yeni', en: 'New' },
  'coord.followup.contacted': { tr: 'İletişim kuruldu', en: 'Contacted' },
  'coord.followup.in_progress': { tr: 'Sürüyor', en: 'In progress' },
  'coord.followup.resolved': { tr: 'Çözüldü', en: 'Resolved' },
  'coord.followup.blocked': { tr: 'Engelli', en: 'Blocked' },
} as const;

export const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }): JSX.Element {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      if (typeof window === 'undefined') return 'tr';
      const stored = window.localStorage?.getItem(STORAGE_KEY);
      return stored === 'en' || stored === 'tr' ? stored : 'tr';
    } catch {
      return 'tr';
    }
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem(STORAGE_KEY, language);
        document.documentElement.lang = language;
      }
    } catch {
      // localStorage may be disabled in some test envs
    }
  }, [language]);

  const setLanguage = useCallback((lang: Language) => setLanguageState(lang), []);

  const t = useCallback(
    (key: keyof typeof STRINGS, vars?: Record<string, string>) => {
      const entry = STRINGS[key];
      let out: string = entry[language];
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          out = out.replace(`{${k}}`, v);
        }
      }
      return out;
    },
    [language],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({ language, setLanguage, t }),
    [language, setLanguage, t],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside <LanguageProvider>');
  return ctx;
}
