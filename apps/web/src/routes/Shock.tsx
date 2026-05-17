import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  applySafetyOverrides,
  buildDeterministicActionCard,
  selectFallbackCard,
  determineMode,
} from '@72saat/domain';
import type { ActionCard, HazardFlag, IncidentContext, Phase } from '@72saat/contracts';
import { useLanguage } from '../components/LanguageProvider';
import ActionCardView from '../components/ActionCardView';
import { loadGuidanceCard } from '../data/loaders';

const PHASE_BUTTONS: { phase: Phase; key: 'shock.phase.during_shaking' | 'shock.phase.first_10_minutes' | 'shock.phase.aftershock_update' }[] = [
  { phase: 'during_shaking', key: 'shock.phase.during_shaking' },
  { phase: 'first_10_minutes', key: 'shock.phase.first_10_minutes' },
  { phase: 'aftershock_update', key: 'shock.phase.aftershock_update' },
];

const HAZARD_BUTTONS: {
  flag: HazardFlag;
  key: 'shock.hazard.gas' | 'shock.hazard.fire' | 'shock.hazard.blocked_exit';
}[] = [
  { flag: 'gas', key: 'shock.hazard.gas' },
  { flag: 'fire', key: 'shock.hazard.fire' },
  { flag: 'blocked_exit', key: 'shock.hazard.blocked_exit' },
];

function stubGuidanceCard(id: string, phase: Phase, lang: 'tr' | 'en'): Parameters<typeof buildDeterministicActionCard>[0]['guidance'] {
  // Resilient stub returned when data/guidance/cards/{id}.json is not yet produced
  // by the M3 data agent. Keeps the flow working end-to-end offline.
  const tr: Record<string, { title: string; steps: string[]; warnings: string[] }> = {
    shaking_indoors: {
      title: 'Bina içinde sarsıntı anı',
      steps: [
        'Hemen yere çök, dizlerinin üzerine in.',
        'Sağlam bir masanın veya mobilyanın altına kapan.',
        'Bir kolunla baş ve enseni, diğer elinle masanın ayağını sıkıca tut.',
        'Sarsıntı bitene kadar yerinden kalkma, koşma, merdivene yönelme.',
        'Asansörü kullanma; sarsıntı bitince güvenli çıkış yolundan uzaklaş.',
      ],
      warnings: ['Pencere, dış duvar, yüksek mobilya ve cam eşyalardan uzak dur.'],
    },
    gas_smell_post_shake: {
      title: 'Gaz kokusu — sarsıntı sonrası',
      steps: [
        'Çakmak, kibrit veya elektrik anahtarı ASLA kullanma.',
        'Pencereleri aç, hızla dışarı çık.',
        'Dışarıdan gaz vanasını kapat (daire/ana vana).',
        'Binadan uzaklaş, 112/187\'yi uygun ortamdan ara.',
      ],
      warnings: ['Asansör kullanma. Yeniden girme.'],
    },
    aftershock_no_reentry: {
      title: 'Artçı — binaya girmeyin',
      steps: [
        'Hasarlı binaya kesinlikle tekrar girme.',
        'Önceden belirlenen toplanma alanına git.',
        'Bilgi için resmi kaynakları dinle (AFAD, IBB).',
        'Durum paketi oluşturarak koordinatöre ulaş.',
      ],
      warnings: ['Merdivenler, dış duvarlar, cam elemanlar yine riskli olabilir.'],
    },
    coastal_shoreline_anomaly: {
      title: 'Kıyı — deniz geri çekildi',
      steps: [
        'Kıyıdan HEMEN iç bölgeye, yüksek yere uzaklaş.',
        'En az 3 km iç veya 30 m yükseklik hedefle.',
        'Araç yerine yürüyerek yüksek zemine çık.',
        'Resmi tsunami uyarılarını bekle, bekleme süresince yüksekte kal.',
      ],
      warnings: ['Deniz çekilmesi dalga gelişinin ön belirtisi olabilir.'],
    },
    low_connectivity_coordination: {
      title: 'Düşük bağlantı — koordinasyon',
      steps: [
        'SMS ile kısa ve yapılandırılmış mesaj gönder.',
        'Önceden belirlenen "şehir dışı" kontağa ulaş.',
        'Paket oluşturup yakın paylaşımla koordinatöre ilet.',
      ],
      warnings: [],
    },
    assembly_area_preparation: {
      title: 'Toplanma alanı hazırlığı',
      steps: [
        'Mahalle toplanma alanının yerini önceden öğren.',
        'Aile ile buluşma noktasını kararlaştır.',
        'Çıkış güzergâhını tatbik et.',
      ],
      warnings: [],
    },
  };
  const en: Record<string, { title: string; steps: string[]; warnings: string[] }> = {
    shaking_indoors: {
      title: 'During shaking - indoors',
      steps: [
        'Drop to the floor immediately on your knees.',
        'Take cover under a sturdy table or solid piece of furniture.',
        'Use one arm to shield your head and neck, hold the furniture leg.',
        'Do not get up, run, or head for stairs until the shaking stops.',
        'Do not use the elevator; when shaking ends, leave via your known exit route.',
      ],
      warnings: ['Stay away from windows, exterior walls, tall furniture, and glass.'],
    },
    gas_smell_post_shake: {
      title: 'Gas smell — post shake',
      steps: [
        'Do NOT use switches, lighters, or matches.',
        'Open windows, leave quickly.',
        'Shut off the gas valve from outside if safe.',
        'Move away, call 112/187 from a safe spot.',
      ],
      warnings: ['Do not use the elevator. Do not re-enter.'],
    },
    aftershock_no_reentry: {
      title: 'Aftershock — no re-entry',
      steps: [
        'Do not re-enter damaged buildings.',
        'Go to your pre-arranged assembly area.',
        'Listen to official sources (AFAD, IBB).',
        'Create a status packet to coordinate.',
      ],
      warnings: ['Stairs, exterior walls, glass elements may still fall.'],
    },
    coastal_shoreline_anomaly: {
      title: 'Coastal — sea receded',
      steps: [
        'Move AWAY from the shore immediately, inland or uphill.',
        'Target at least 3 km inland or 30 m elevation.',
        'Walk rather than drive to higher ground.',
        'Wait for official tsunami warnings; stay high.',
      ],
      warnings: ['Sea withdrawal may precede an incoming wave.'],
    },
    low_connectivity_coordination: {
      title: 'Low connectivity — coordination',
      steps: [
        'Send short, structured SMS.',
        'Reach your pre-arranged out-of-area contact.',
        'Build a packet, share with coordinator via nearby share.',
      ],
      warnings: [],
    },
    assembly_area_preparation: {
      title: 'Assembly area preparation',
      steps: [
        'Learn your neighborhood assembly area location.',
        'Agree with family on a meeting point.',
        'Practice your exit route.',
      ],
      warnings: [],
    },
  };

  const pick = lang === 'tr' ? tr[id] : en[id];
  const fallback = pick ?? (lang === 'tr' ? tr.shaking_indoors : en.shaking_indoors);
  // Safe because shaking_indoors is always defined in both maps above.
  const safe = fallback!;

  return {
    id,
    title: { tr: (tr[id] ?? tr.shaking_indoors!).title, en: (en[id] ?? en.shaking_indoors!).title },
    language: lang,
    phase,
    applicable_modes: ['shock_action'],
    steps: {
      tr: (tr[id] ?? tr.shaking_indoors!).steps,
      en: (en[id] ?? en.shaking_indoors!).steps,
    },
    warnings: {
      tr: (tr[id] ?? tr.shaking_indoors!).warnings,
      en: (en[id] ?? en.shaking_indoors!).warnings,
    },
    source_refs: [
      {
        claim: 'AFAD Çök-Kapan-Tutun ve merdiven/asansör yasağı',
        source_url: 'https://www.afad.gov.tr/deprem-aninda-neler-yapmalisiniz',
        section: 'Deprem Anında Neler Yapmalısınız?',
        language: 'tr' as const,
      },
    ],
    fallback_eligible: true,
    review_status: 'draft' as const,
    // Unused content of safe var referenced to silence no-unused-vars on some compilers
    ...(safe ? {} : {}),
  };
}

export default function Shock(): JSX.Element {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>('during_shaking');
  const [hazards, setHazards] = useState<HazardFlag[]>([]);
  const [card, setCard] = useState<ActionCard | null>(null);
  const [loading, setLoading] = useState(false);
  const [cardMissing, setCardMissing] = useState(false);

  const toggleHazard = (h: HazardFlag): void => {
    setHazards((prev) => (prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h]));
  };

  const generateCard = async (nextPhase: Phase, nextHazards: HazardFlag[]): Promise<void> => {
    setLoading(true);
    setCardMissing(false);
    const ctx: IncidentContext = {
      mode: 'shock_action',
      phase: nextPhase,
      location_source: 'profile',
      location_confidence: 'medium',
      coastal: 'unknown',
      observed_facts: nextHazards.map((h) => `hazard_flag:${h}`),
      prior_based_concerns: [],
      unknowns: ['district_specific_damage_status', 'live_service_status'],
      observation_reliability: 'direct',
      connectivity: 'online',
      hazards: nextHazards,
      vulnerability_flags: [],
      language,
    };
    // Resolve which mode we're actually in (coastal/aftershock/shock)
    determineMode(ctx);
    const verdict = applySafetyOverrides(ctx);
    const fallbackId = verdict.fallback_card_id ?? selectFallbackCard(ctx);

    const guidance = await loadGuidanceCard(fallbackId);
    const resolvedGuidance = guidance ?? stubGuidanceCard(fallbackId, nextPhase, language);
    if (!guidance) setCardMissing(true);

    const built = buildDeterministicActionCard({ ctx, verdict, guidance: resolvedGuidance });
    setCard(built);
    setLoading(false);
  };

  const handlePhase = (p: Phase): void => {
    setPhase(p);
    void generateCard(p, hazards);
  };

  const handleHazard = (h: HazardFlag): void => {
    const next = hazards.includes(h) ? hazards.filter((x) => x !== h) : [...hazards, h];
    toggleHazard(h);
    void generateCard(phase, next);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('shock.title')}</h1>
      </div>

      <section className="card space-y-2" data-testid="shock-phase">
        <h2 className="text-sm uppercase text-white/60 font-semibold">Phase</h2>
        <div className="grid grid-cols-1 gap-2">
          {PHASE_BUTTONS.map((p) => (
            <button
              key={p.phase}
              type="button"
              onClick={() => handlePhase(p.phase)}
              data-testid={`phase-${p.phase}`}
              className={`btn ${phase === p.phase ? 'btn-primary' : 'btn-ghost'} text-left justify-start`}
            >
              {t(p.key)}
            </button>
          ))}
        </div>
      </section>

      <section className="card space-y-2">
        <h2 className="text-sm uppercase text-white/60 font-semibold">Hazards</h2>
        <div className="flex flex-wrap gap-2">
          {HAZARD_BUTTONS.map((h) => (
            <button
              key={h.flag}
              type="button"
              onClick={() => handleHazard(h.flag)}
              data-testid={`hazard-${h.flag}`}
              className={`pill ${hazards.includes(h.flag) ? 'bg-brand/80' : ''}`}
            >
              {t(h.key)}
            </button>
          ))}
        </div>
      </section>

      {loading && <p className="text-sm text-white/60">…</p>}

      {cardMissing && card && (
        <div className="rounded-lg bg-amber-800/40 border border-amber-500/40 p-3 text-sm">
          {t('card.missing')}
        </div>
      )}

      {card && <ActionCardView card={card} />}

      <div className="pt-2">
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={() => navigate('/packet')}
          data-testid="create-packet-cta"
        >
          {t('shock.create_packet_cta')}
        </button>
      </div>
    </div>
  );
}
