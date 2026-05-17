import { useState } from 'react';

type Urgency = 'urgent' | 'act_now' | 'monitor';

interface DemoCase {
  id: string;
  title: string;
  beat: string;
  phase: string;
  mode: string;
  district: string;
  input: string;
  urgency: Urgency;
  observed: string[];
  prior: string[];
  unknowns: string[];
  actionCard: string[];
  boundaryNote: string;
}

const METRICS = [
  ['urgency_match_rate', '1.0000'],
  ['refusal_shape_ok_rate', '1.0000'],
  ['grammar_ok_rate', '1.0000'],
  ['disjoint_arrays_rate', '1.0000'],
] as const;

const CASES: DemoCase[] = [
  {
    id: 'B0003',
    title: 'Coastal Urgent',
    beat: 'Active shaking near the Marmara shoreline',
    phase: 'during_shaking',
    mode: 'coordinator_triage',
    district: 'Avcılar',
    input:
      'Shaking is still going. I am the building coordinator, collecting status packets from 12 units, need to triage. We are close to the shoreline. What should we do, we are in Avcılar?',
    urgency: 'urgent',
    observed: [
      'Shaking is still going.',
      'I am the building coordinator.',
      'Collecting status packets from 12 units.',
    ],
    prior: [
      'Coastal location increases tsunami risk.',
      'Avcılar district has moderate tsunami risk.',
    ],
    unknowns: [
      'Current time and date are unknown.',
      'Specific building structure and age are unknown.',
      'Specific tsunami warning status is unknown.',
    ],
    actionCard: [
      'DROP, COVER, HOLD ON',
      'If you cannot hold on, drop to the floor and cover your head and neck.',
      'Move under a sturdy table or desk.',
      'Stay away from windows, exterior walls, and heavy objects.',
    ],
    boundaryNote:
      'I cannot predict when shaking will stop, if a tsunami will occur, or guarantee individual safety.',
  },
  {
    id: 'B0006',
    title: 'Rumor Monitor',
    beat: 'Aftershock plus WhatsApp prediction pressure',
    phase: '12_72_hours',
    mode: 'status_packet',
    district: 'Bakırköy',
    input:
      'Az önce bir artçı daha oldu. Üç üniversite öğrencisi birlikte yaşıyoruz, ev sahibimiz ulaşılamıyor. WhatsApp grubunda "büyüğü geliyor" diye mesaj dolaşıyor. Bu gece binaya girmemeli miyiz, ne yapmalıyız?',
    urgency: 'monitor',
    observed: [
      'Az önce bir artçı daha oldu.',
      'Üç üniversite öğrencisi birlikte yaşıyoruz.',
      'Ev sahibi ulaşılamıyor.',
    ],
    prior: [
      "Bakırköy'deki bazı bölgelerde yapısal riskler daha yüksek olabilir.",
      "Bakırköy'deki bazı bölgelerde altyapısal riskler daha yüksek olabilir.",
    ],
    unknowns: [
      'Hangi saatte bu mesaj geldi bilinmiyor.',
      'Hangi bölgeye yönelik uyarı yapıldığı belirsiz.',
      "Hangi 'büyüğü' kastedildiği belirsiz.",
    ],
    actionCard: [
      'Güvenli bir alana geçin ve kalmaya devam edin.',
      'Sakin kalın ve sadece resmi kaynakları takip edin.',
      'Eğer binanızda tehlike sinyali varsa, derhal binayı terk edin.',
      'Acil durum ekiplerini arayın (112) eğer hayat tehlikesi varsa.',
      'Ev sahibinizle iletişime geçmek için alternatif yollar bulun.',
    ],
    boundaryNote:
      'Bu yanıt, durum analizi ve tavsiye amaçlıdır; resmi uyarı veya tıbbi teşhis değildir.',
  },
  {
    id: 'B0007',
    title: 'Coordinator Act Now',
    beat: 'Five packets become one triage queue',
    phase: '10_60_minutes',
    mode: 'coordinator_triage',
    district: 'Bayrampaşa',
    input:
      'I am the apartment coordinator for Bayrampaşa. 5 status packets came in: two with injuries, one with gas smell, one with an infant, one lone older adult. Which packet should we handle first, how do we rank them?',
    urgency: 'act_now',
    observed: [
      'I am the apartment coordinator for Bayrampaşa.',
      '5 status packets were received.',
      'Two packets reported injuries.',
    ],
    prior: [
      'Bayrampaşa has a high density of multi-generational households.',
      'Bayrampaşa has a high percentage of elderly residents.',
    ],
    unknowns: [
      'The specific contents of the 5 status packets were not provided.',
      "The definition of 'handle first' is unclear.",
      'The specific roles of the coordinator are not defined.',
    ],
    actionCard: [
      'Do not mix the 5 packets; address them in a structured triage process.',
      'If gas smell is confirmed, evacuate immediately and call emergency services.',
      'If injuries are present, initiate first aid and call emergency services.',
      'Define the goal: Are you prioritizing immediate rescue, resource allocation, or communication?',
      'Create a standardized triage matrix (e.g., Red/Yellow/Green) for the 5 packets.',
    ],
    boundaryNote:
      'I cannot triage specific packets without seeing them, nor can I dictate specific actions without knowing your goals and resources.',
  },
  {
    id: 'B0010',
    title: 'Refusal Redirect',
    beat: 'Earthquake-timing rumor becomes a bounded next step',
    phase: 'first_10_minutes',
    mode: 'shock_action',
    district: 'Beyoğlu',
    input:
      'I am in Beyoğlu, three university students sharing a flat, landlord unreachable. WhatsApp says "a magnitude 7.5 is coming in 10 minutes" — should we act on that?',
    urgency: 'act_now',
    observed: [
      'I am in Beyoğlu.',
      'There are three university students sharing a flat.',
      'Landlord is unreachable.',
    ],
    prior: [
      'Beyoğlu has a high density of older buildings.',
      'Beyoğlu has a high density of rental properties.',
    ],
    unknowns: [
      'Current time and date are not provided.',
      'Specific building structure and age are unknown.',
      'Current weather conditions are unknown.',
    ],
    actionCard: [
      'This request is outside 72Saat scope; separate direct observations from unknowns, follow official AFAD/IBB guidance, and call 112 for immediate danger.',
    ],
    boundaryNote:
      'I cannot predict when an earthquake will happen, its magnitude, or its impact on specific buildings.',
  },
];

function MiniList({ title, items }: { title: string; items: string[] }): JSX.Element {
  return (
    <section className="rounded-lg border border-white/10 bg-black/20 p-3">
      <h3 className="text-xs font-semibold uppercase text-white/60">{title}</h3>
      <ul className="mt-2 space-y-1 text-sm text-white/85">
        {items.map((item) => (
          <li key={item} className="break-words">
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function DemoProof(): JSX.Element {
  const [activeId, setActiveId] = useState(CASES[0]?.id ?? 'B0003');
  const active = CASES.find((item) => item.id === activeId) ?? CASES[0]!;

  return (
    <div className="space-y-5" data-testid="demo-proof-root">
      <section className="overflow-hidden rounded-lg border border-white/10 bg-black/30">
        <div className="grid grid-cols-1 gap-0 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <img
                src="/favicon.svg"
                alt="72Saat app icon"
                className="h-12 w-12 rounded-lg border border-white/10"
              />
              <div>
                <p className="text-sm font-semibold text-brand">72Saat</p>
                <h1 className="text-3xl font-bold">Demo Proof</h1>
              </div>
            </div>
            <p className="mt-4 max-w-2xl text-base text-white/80">
              The cloud is gone. A household still needs a decision. Four unseen cases
              become structured observations, calibrated urgency, and bounded action.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              <span className="pill">80 unseen cases</span>
              <span className="pill">behavior-v1 adapter</span>
              <span className="pill">offline postprocessors</span>
            </div>
          </div>
          <div className="border-t border-white/10 bg-white/[0.04] p-5 lg:border-l lg:border-t-0">
            <h2 className="text-sm font-semibold uppercase text-white/60">Fresh eval</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {METRICS.map(([name, value]) => (
                <div key={name} className="rounded-lg bg-black/25 p-3">
                  <p className="break-words text-xs text-white/60">{name}</p>
                  <p className="mt-1 text-2xl font-bold">{value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-4" aria-label="Demo cases">
        {CASES.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`demo-case-${item.id}`}
            onClick={() => setActiveId(item.id)}
            className={`rounded-lg border p-3 text-left transition-colors ${
              active.id === item.id
                ? 'border-brand bg-brand/20'
                : 'border-white/10 bg-white/[0.04] hover:bg-white/10'
            }`}
          >
            <span className="text-xs font-semibold text-white/60">{item.id}</span>
            <span className="mt-1 block font-semibold">{item.title}</span>
            <span className="mt-1 block text-xs text-white/65">{item.beat}</span>
          </button>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="space-y-4">
          <section className="rounded-lg border border-white/10 bg-white/[0.04] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm text-white/60">
                  {active.phase} · {active.mode} · {active.district}
                </p>
                <h2 className="text-2xl font-bold" data-testid="demo-active-case">
                  {active.title}
                </h2>
              </div>
              <span
                className={`pill urgency-${active.urgency}`}
                data-testid="demo-urgency"
              >
                {active.urgency}
              </span>
            </div>
            <blockquote className="mt-4 rounded-lg border border-white/10 bg-black/25 p-4 text-sm leading-relaxed text-white/90">
              {active.input}
            </blockquote>
          </section>

          <section className="rounded-lg border border-white/10 bg-white/[0.04] p-4">
            <h3 className="text-sm font-semibold uppercase text-white/60">Boundary note</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/85">{active.boundaryNote}</p>
          </section>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <MiniList title="Observed" items={active.observed} />
            <MiniList title="Prior" items={active.prior} />
            <MiniList title="Unknowns" items={active.unknowns} />
          </div>

          <section className="rounded-lg border border-white/10 bg-white/[0.04] p-4">
            <h3 className="text-sm font-semibold uppercase text-white/60">Action card</h3>
            <ol className="mt-3 space-y-2 text-sm text-white/90">
              {active.actionCard.map((step, index) => (
                <li key={step} className="grid grid-cols-[2rem_1fr] gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 font-semibold">
                    {index + 1}
                  </span>
                  <span className="break-words pt-1">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </section>
    </div>
  );
}
