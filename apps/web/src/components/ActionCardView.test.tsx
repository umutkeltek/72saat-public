import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ActionCard } from '@72saat/contracts';
import ActionCardView from './ActionCardView';
import { LanguageProvider } from './LanguageProvider';

const sampleCard: ActionCard = {
  id: 'card_shaking_indoors',
  title: 'Bina içinde sarsıntı anı',
  language: 'tr',
  phase: 'during_shaking',
  urgency: 'urgent',
  why_chosen: 'active_shaking',
  observed_facts: ['hazard_flag:gas'],
  prior_based_concerns: ['district_average_risk'],
  unknowns: ['live_service_status'],
  steps: ['Çök.', 'Kapan.', 'Tutun.'],
  warnings: ['Asansör kullanma.'],
  source_refs: [
    {
      claim: 'AFAD Çök-Kapan-Tutun',
      source_url: 'https://www.afad.gov.tr/deprem-aninda-neler-yapmalisiniz',
      section: 'Deprem Anı',
      language: 'tr',
    },
  ],
  boundary_note: '72Saat canlı servis durumunu doğrulayamaz.',
  fallback_used: true,
  generated_at: new Date().toISOString(),
};

describe('ActionCardView', () => {
  it('renders all required sections including sources and fallback banner', () => {
    render(
      <LanguageProvider>
        <ActionCardView card={sampleCard} />
      </LanguageProvider>,
    );
    expect(screen.getByTestId('action-card')).toBeInTheDocument();
    expect(screen.getByTestId('fallback-banner')).toBeInTheDocument();
    expect(screen.getByTestId('why-chosen')).toBeInTheDocument();
    expect(screen.getByTestId('observed-facts')).toBeInTheDocument();
    expect(screen.getByTestId('prior-concerns')).toBeInTheDocument();
    expect(screen.getByTestId('unknowns')).toBeInTheDocument();
    expect(screen.getByTestId('steps')).toBeInTheDocument();
    expect(screen.getByTestId('warnings')).toBeInTheDocument();
    expect(screen.getByTestId('source-refs')).toBeInTheDocument();
    // Urgency pill must carry the urgency label
    expect(screen.getByTestId('action-card-urgency').textContent).toBe('urgent');
  });

  it('omits fallback banner when not a fallback', () => {
    render(
      <LanguageProvider>
        <ActionCardView card={{ ...sampleCard, fallback_used: false }} />
      </LanguageProvider>,
    );
    expect(screen.queryByTestId('fallback-banner')).toBeNull();
  });
});
