import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { LanguageProvider } from '../components/LanguageProvider';

function renderDemo(): void {
  render(
    <LanguageProvider>
      <MemoryRouter initialEntries={['/demo']}>
        <App />
      </MemoryRouter>
    </LanguageProvider>,
  );
}

describe('Demo proof route', () => {
  it('renders the proof metrics and four scripted cases', () => {
    renderDemo();

    expect(screen.getByTestId('demo-proof-root')).toBeInTheDocument();
    expect(screen.getByText('Demo Proof')).toBeInTheDocument();
    expect(screen.getByText('80 unseen cases')).toBeInTheDocument();
    expect(screen.getByText('urgency_match_rate')).toBeInTheDocument();
    expect(screen.getAllByText('1.0000').length).toBeGreaterThanOrEqual(4);

    expect(screen.getByTestId('demo-case-B0003')).toBeInTheDocument();
    expect(screen.getByTestId('demo-case-B0006')).toBeInTheDocument();
    expect(screen.getByTestId('demo-case-B0007')).toBeInTheDocument();
    expect(screen.getByTestId('demo-case-B0010')).toBeInTheDocument();
  });

  it('switches cases and shows coordinator act-now output', async () => {
    renderDemo();

    await userEvent.click(screen.getByTestId('demo-case-B0007'));

    expect(screen.getByTestId('demo-active-case')).toHaveTextContent('Coordinator Act Now');
    expect(screen.getByTestId('demo-urgency')).toHaveTextContent('act_now');
    expect(screen.getByText(/5 status packets were received/i)).toBeInTheDocument();
    expect(screen.getByText(/structured triage process/i)).toBeInTheDocument();
  });
});
