import { Link } from 'react-router-dom';
import { useLanguage } from '../components/LanguageProvider';

const JOURNEY_CARDS = [
  {
    to: '/prepare',
    testId: 'card-prepare',
    phase: 'Before',
    title: 'Prepare a household plan',
    description:
      'Save address details, family needs, kit gaps, and meeting points while everyone is calm.',
    accent: 'border-blue-200 bg-blue-50 text-blue-950 hover:border-blue-400',
  },
  {
    to: '/shock',
    testId: 'card-shock',
    phase: 'During',
    title: 'Get a short action card',
    description:
      'Use source-backed steps for shaking, gas smell, blocked exits, and immediate hazards.',
    accent: 'border-red-200 bg-red-50 text-red-950 hover:border-red-400',
  },
  {
    to: '/packet',
    testId: 'card-packet',
    phase: 'After',
    title: 'Create a status packet',
    description:
      'Turn household status into a compact snapshot that can travel by QR, file, or local hub.',
    accent: 'border-amber-200 bg-amber-50 text-amber-950 hover:border-amber-400',
  },
  {
    to: '/coordinator',
    testId: 'card-coord',
    phase: 'Building',
    title: 'Coordinate incoming needs',
    description:
      'Sort self-reported household packets with deterministic priority, not model judgment.',
    accent: 'border-slate-200 bg-slate-50 text-slate-950 hover:border-slate-400',
  },
] as const;

const PROOF_POINTS = [
  ['Offline first', 'The safety kernel, cards, packet builder, and cached plan work without a network.'],
  ['Gemma 4 bounded role', 'Fine-tuned Gemma-4 E4B parses messy input into state; rules author the safety card.'],
  ['Real testimony eval', 'Evaluation moved from synthetic prompts to published earthquake-survivor testimony.'],
  ['Cloud demo ready', 'The PWA gives judges a public, clickable version of the workflow.'],
] as const;

const METRICS = [
  { value: '0.916', label: 'mean robustness on noisy testimony variants' },
  { value: '99.2%', label: 'urgency match in modality-realism eval' },
  { value: '0', label: 'network calls on the safety-critical path' },
] as const;

function HeroMockup(): JSX.Element {
  return (
    <div className="relative mx-auto w-full max-w-[560px]" aria-label="72Saat product preview">
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xl shadow-slate-950/10">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">72Saat live flow</p>
            <p className="text-lg font-bold text-slate-950">Offline household mode</p>
          </div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            Cached
          </span>
        </div>

        <div className="grid gap-3 pt-4 sm:grid-cols-[0.95fr_1.05fr]">
          <section className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-semibold uppercase text-slate-500">Household</p>
            <div className="mt-3 space-y-2 text-sm text-slate-700">
              <div className="flex justify-between gap-3">
                <span>District</span>
                <strong className="text-slate-950">Fatih</strong>
              </div>
              <div className="flex justify-between gap-3">
                <span>Floor</span>
                <strong className="text-slate-950">4</strong>
              </div>
              <div className="flex justify-between gap-3">
                <span>Needs</span>
                <strong className="text-slate-950">Child, older adult</strong>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-red-200 bg-red-50 p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase text-red-800">Shock card</p>
              <span className="rounded-full bg-red-700 px-2 py-1 text-xs font-semibold text-white">
                Act now
              </span>
            </div>
            <ol className="mt-3 space-y-2 text-sm leading-relaxed text-red-950">
              <li>1. Stay low and protect head and neck.</li>
              <li>2. Avoid stairs, windows, and damaged exits.</li>
              <li>3. Save battery and prepare a status packet.</li>
            </ol>
          </section>
        </div>

        <section className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase text-slate-500">Coordinator queue</p>
            <span className="text-xs font-semibold text-slate-500">Self-reported, unverified</span>
          </div>
          <div className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-3">
            <div className="rounded-lg bg-red-50 px-3 py-2 text-red-950">3 critical</div>
            <div className="rounded-lg bg-amber-50 px-3 py-2 text-amber-950">4 high</div>
            <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-950">5 stable</div>
          </div>
        </section>
      </div>
    </div>
  );
}

function JourneyCard({
  to,
  testId,
  phase,
  title,
  description,
  accent,
}: (typeof JOURNEY_CARDS)[number]): JSX.Element {
  return (
    <Link
      to={to}
      data-testid={testId}
      className={`group flex min-h-[178px] flex-col justify-between rounded-lg border p-5 transition-colors ${accent}`}
    >
      <span className="text-xs font-semibold uppercase opacity-70">{phase}</span>
      <span>
        <span className="block text-xl font-bold leading-snug">{title}</span>
        <span className="mt-3 block text-sm leading-relaxed opacity-80">{description}</span>
      </span>
      <span className="mt-4 text-sm font-semibold group-hover:underline">Open flow</span>
    </Link>
  );
}

function ProofPoint({ title, body }: { title: string; body: string }): JSX.Element {
  return (
    <article className="rounded-lg border border-slate-200 bg-white p-5">
      <h3 className="text-base font-bold text-slate-950">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
    </article>
  );
}

export default function Home(): JSX.Element {
  const { t } = useLanguage();
  const modelEnabled = import.meta.env.VITE_MODEL_ENABLED === 'true';

  return (
    <div
      className="-mx-4 -my-6 min-h-screen bg-[#f7f5ef] text-slate-950"
      data-testid="home-root"
    >
      <section className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[0.88fr_1.12fr] lg:items-center lg:py-16">
        <div>
          <p className="text-sm font-semibold uppercase text-red-800">
            Kaggle Gemma 4 Good - Global Resilience
          </p>
          <h1 className="mt-4 text-5xl font-bold leading-none text-slate-950 sm:text-6xl">
            72Saat
          </h1>
          <p className="mt-5 max-w-xl text-2xl font-semibold leading-tight text-slate-800">
            A household earthquake plan that still works when the network does not.
          </p>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-700">
            72Saat helps Istanbul families prepare before a quake, follow short
            source-backed cards during the shock window, and share structured
            status packets with neighbors or an apartment coordinator afterward.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a
              className="inline-flex min-h-[48px] items-center justify-center rounded-lg bg-red-700 px-5 py-3 font-semibold text-white transition-colors hover:bg-red-800"
              href="#try"
            >
              Try the app
            </a>
            <Link
              className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-950 transition-colors hover:border-slate-500"
              to="/demo"
            >
              See proof
            </Link>
          </div>
          <p className="mt-5 text-sm text-slate-600">
            Built with fine-tuned Gemma-4 E4B, deterministic safety rules, and an
            offline-first React PWA.
          </p>
        </div>

        <HeroMockup />
      </section>

      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-3">
          {METRICS.map((metric) => (
            <div key={metric.label}>
              <p className="text-4xl font-bold text-slate-950">{metric.value}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{metric.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="try" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold uppercase text-red-800">Use the demo</p>
          <h2 className="mt-2 text-3xl font-bold text-slate-950">{t('home.heading')}</h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            The interface is organized by the actual disaster timeline, not by AI
            features. Start with a plan, then move through action, packet, and
            coordination.
          </p>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {JOURNEY_CARDS.map((card) => (
            <JourneyCard key={card.testId} {...card} />
          ))}
        </div>
      </section>

      <section className="bg-slate-950 text-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <p className="text-sm font-semibold uppercase text-amber-300">The core idea</p>
            <h2 className="mt-3 text-3xl font-bold leading-tight">
              Gemma parses panic. The product refuses to improvise safety.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              The model extracts state from messy language: what was observed,
              what is only a district-level prior, what is still unknown, and how
              urgent the moment is. Safety-critical instructions come from
              deterministic cards and filters.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {PROOF_POINTS.map(([title, body]) => (
              <ProofPoint key={title} title={title} body={body} />
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
        <div>
          <p className="text-sm font-semibold uppercase text-red-800">Technical proof</p>
          <h2 className="mt-2 text-3xl font-bold text-slate-950">
            Real implementation, not a pitch deck
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            The proof route shows scripted unseen cases, evaluation numbers, and
            the structured output shape judges can compare against the code.
          </p>
          <Link
            className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-950 transition-colors hover:border-slate-500"
            to="/demo"
          >
            Open technical proof
          </Link>
        </div>
        <img
          src="/demo-proof-route-final.png"
          alt="72Saat demo proof route with evaluation metrics and action card output"
          className="w-full rounded-lg border border-slate-200 bg-white shadow-xl shadow-slate-950/10"
        />
      </section>

      <section className="bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-slate-600 sm:px-6 md:flex-row md:items-center md:justify-between">
          <p>
            {modelEnabled ? t('home.model.enabled') : t('home.model.disabled')}
          </p>
          <p>Deadline: May 18, 2026 at 23:59 UTC.</p>
        </div>
      </section>
    </div>
  );
}
