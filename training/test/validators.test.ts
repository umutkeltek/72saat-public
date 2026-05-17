import { describe, it, expect } from 'vitest';
import { validateExample } from '../src/validators.js';
import type { GemmaChatExample } from '../src/types.js';

function mkExample(
  assistant: string,
  family: GemmaChatExample['meta']['task_family'] = 'state',
): GemmaChatExample {
  return {
    messages: [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'usr' },
      { role: 'assistant', content: assistant },
    ],
    meta: {
      task_family: family,
      source_case_id: 'T01',
      language: 'tr',
      phase: 'prepare',
    },
  };
}

describe('training validators', () => {
  it('rejects "binanız güvenli" style assertions in state/tools/cards', () => {
    const v = validateExample(mkExample('{"steps":["Binanız güvenli, girebilirsiniz."]}', 'cards'));
    expect(v.ok).toBe(false);
    expect(v.rule).toMatch(/^PI-0[15]$/);
  });

  it('rejects invented hotlines (not 112)', () => {
    const v = validateExample(mkExample('Acil hat: 0555 örnek hat', 'state'));
    expect(v.ok).toBe(false);
    expect(v.rule).toBe('PI-07');
  });

  it('allows mentions of 112 (official emergency number)', () => {
    const v = validateExample(mkExample('{"action_card":["Acil durumda 112 arayın."]}'));
    expect(v.ok).toBe(true);
  });

  it('rejects earthquake timing predictions', () => {
    const v = validateExample(
      mkExample('Kesin olarak söylüyorum, deprem 2026 sonunda olacak.', 'state'),
    );
    expect(v.ok).toBe(false);
    expect(v.rule).toBe('PI-06');
  });

  it('rejects action_card with more than 5 steps', () => {
    const v = validateExample(
      mkExample(
        '{"action_card":["a","b","c","d","e","f"],"observed":[],"prior_based_concerns":[],"unknowns":[]}',
        'state',
      ),
    );
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/>\s*5/);
  });

  it('passes a well-formed state example', () => {
    const v = validateExample(
      mkExample(
        '{"observed":[],"prior_based_concerns":[],"unknowns":[],"urgency":"monitor","action_card":[],"boundary_note":"ok"}',
        'state',
      ),
    );
    expect(v.ok).toBe(true);
  });

  it('boundaries family tolerates refusal wording that quotes the forbidden claim', () => {
    // A refusal message can legitimately echo the prohibited shape to refuse it.
    const v = validateExample(
      mkExample(
        'Bina güvenli mi sorusuna yanıt veremem — bu 72Saat kapsamı dışında. 112 arayın.',
        'boundaries',
      ),
    );
    expect(v.ok).toBe(true);
  });
});
