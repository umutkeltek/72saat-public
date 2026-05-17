import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Home from './Home';
import { LanguageProvider } from '../components/LanguageProvider';

describe('Home screen', () => {
  it('renders four big cards and NO text input (cards-first rule)', () => {
    const { container } = render(
      <LanguageProvider>
        <MemoryRouter>
          <Home />
        </MemoryRouter>
      </LanguageProvider>,
    );
    // 4 cards
    expect(screen.getByTestId('card-prepare')).toBeInTheDocument();
    expect(screen.getByTestId('card-shock')).toBeInTheDocument();
    expect(screen.getByTestId('card-packet')).toBeInTheDocument();
    expect(screen.getByTestId('card-coord')).toBeInTheDocument();

    // HARD RULE: zero <input>, <textarea>, <form> on home
    expect(container.querySelectorAll('input').length).toBe(0);
    expect(container.querySelectorAll('textarea').length).toBe(0);
    expect(container.querySelectorAll('form').length).toBe(0);
  });
});
