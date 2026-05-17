import type { ActionCard } from '@72saat/contracts';
import SourceRefPopover from './SourceRefPopover';
import { useLanguage } from './LanguageProvider';

interface Props {
  card: ActionCard;
}

function urgencyClass(urgency: ActionCard['urgency']): string {
  switch (urgency) {
    case 'urgent':
      return 'urgency-urgent';
    case 'act_now':
      return 'urgency-act_now';
    default:
      return 'urgency-monitor';
  }
}

export default function ActionCardView({ card }: Props): JSX.Element {
  const { t } = useLanguage();

  return (
    <article
      className="card space-y-4"
      data-testid="action-card"
      aria-label={card.title}
    >
      <header className="flex items-start justify-between gap-2 flex-wrap">
        <h2 className="text-xl font-bold">{card.title}</h2>
        <span
          className={`pill ${urgencyClass(card.urgency)}`}
          data-testid="action-card-urgency"
        >
          {card.urgency}
        </span>
      </header>

      {card.fallback_used && (
        <div
          className="rounded-lg bg-amber-900/50 border border-amber-500/40 p-3 text-sm"
          data-testid="fallback-banner"
        >
          {t('card.fallback_banner')}
        </div>
      )}

      <section data-testid="why-chosen">
        <h3 className="text-sm uppercase text-white/60 font-semibold mb-1">
          {t('card.why_chosen')}
        </h3>
        <p className="text-sm">{card.why_chosen}</p>
      </section>

      <section data-testid="observed-facts">
        <h3 className="text-sm uppercase text-white/60 font-semibold mb-1">
          {t('card.observed')}
        </h3>
        {card.observed_facts.length > 0 ? (
          <ul className="list-disc ml-5 space-y-1 text-sm">
            {card.observed_facts.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-white/50">—</p>
        )}
      </section>

      <section data-testid="prior-concerns">
        <h3 className="text-sm uppercase text-white/60 font-semibold mb-1">
          {t('card.prior')}
        </h3>
        {card.prior_based_concerns.length > 0 ? (
          <ul className="list-disc ml-5 space-y-1 text-sm">
            {card.prior_based_concerns.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-white/50">—</p>
        )}
      </section>

      <section data-testid="unknowns">
        <h3 className="text-sm uppercase text-white/60 font-semibold mb-1">
          {t('card.unknown')}
        </h3>
        {card.unknowns.length > 0 ? (
          <ul className="list-disc ml-5 space-y-1 text-sm">
            {card.unknowns.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-white/50">—</p>
        )}
      </section>

      <section data-testid="steps">
        <h3 className="text-sm uppercase text-white/60 font-semibold mb-1">
          {t('card.steps')}
        </h3>
        <ol className="list-decimal ml-5 space-y-1">
          {card.steps.map((s, i) => (
            <li key={i} className="font-medium">{s}</li>
          ))}
        </ol>
      </section>

      {card.warnings.length > 0 && (
        <section data-testid="warnings">
          <h3 className="text-sm uppercase text-white/60 font-semibold mb-1">
            {t('card.warnings')}
          </h3>
          <ul className="list-disc ml-5 space-y-1 text-sm text-amber-200">
            {card.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      <section data-testid="source-refs">
        <h3 className="text-sm uppercase text-white/60 font-semibold mb-2">
          {t('card.sources')}
        </h3>
        <div className="flex flex-wrap gap-2">
          {card.source_refs.map((r, i) => (
            <SourceRefPopover key={i} refItem={r} index={i} />
          ))}
        </div>
      </section>

      <section className="text-xs text-white/60 border-t border-white/10 pt-2">
        <strong>{t('card.boundary')}:</strong> {card.boundary_note}
      </section>
    </article>
  );
}
