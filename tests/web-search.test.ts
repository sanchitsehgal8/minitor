import { describe, expect, it } from 'vitest';
import { normalizeQuery, queryTerms } from '@/lib/privacy/web-search';

describe('web search query processing', () => {
  it('normalizes unicode forms, controls, and repeated whitespace', () => {
    expect(normalizeQuery('  Ｒｅａｃｔ\n\u0000 hooks  ')).toBe('React hooks');
  });

  it('caps long input before it reaches provider APIs', () => {
    expect(normalizeQuery('a'.repeat(500))).toHaveLength(240);
  });

  it('extracts unique searchable terms from natural language', () => {
    expect(queryTerms('How do I learn JavaScript and JavaScript hooks?')).toEqual(['learn', 'javascript', 'hooks']);
  });

  it('handles punctuation-only and stop-word-only queries', () => {
    expect(queryTerms('...!?')).toEqual([]);
    expect(queryTerms('what is it')).toEqual([]);
  });
});
