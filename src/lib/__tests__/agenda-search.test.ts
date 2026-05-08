import { describe, it, expect, vi } from 'vitest';
import { sanitizeAgendaParams, MIN_YEAR, getMaxYear, getCurrentYear, getCurrentMonth } from '../agenda-search';

describe('sanitizeAgendaParams', () => {
  it('should return wasSanitized: false for valid params', () => {
    const valid = {
      view: 'month',
      month: 5,
      year: 2025,
      status: 'scheduled'
    };
    const result = sanitizeAgendaParams(valid);
    expect(result.wasSanitized).toBe(false);
    expect(result.search.year).toBe(2025);
    expect(result.search.month).toBe(5);
  });

  it('should fix year 1970', () => {
    const invalid = { year: 1970, month: 0 };
    const result = sanitizeAgendaParams(invalid);
    expect(result.wasSanitized).toBe(true);
    expect(result.search.year).toBe(getCurrentYear());
    expect(result.reasons).toContain('Invalid year (1970), fallback to ' + getCurrentYear());
  });

  it('should fix non-numeric year', () => {
    const invalid = { year: 'abc', month: 0 };
    const result = sanitizeAgendaParams(invalid);
    expect(result.wasSanitized).toBe(true);
    expect(result.search.year).toBe(getCurrentYear());
  });

  it('should fix year out of bounds (too low)', () => {
    const invalid = { year: 2010, month: 0 };
    const result = sanitizeAgendaParams(invalid);
    expect(result.wasSanitized).toBe(true);
    expect(result.search.year).toBe(getCurrentYear());
  });

  it('should fix year out of bounds (too high)', () => {
    const invalid = { year: getMaxYear() + 1, month: 0 };
    const result = sanitizeAgendaParams(invalid);
    expect(result.wasSanitized).toBe(true);
    expect(result.search.year).toBe(getCurrentYear());
  });

  it('should fix invalid month', () => {
    const invalid = { year: 2025, month: 12 };
    const result = sanitizeAgendaParams(invalid);
    expect(result.wasSanitized).toBe(true);
    expect(result.search.month).toBe(getCurrentMonth());
  });

  it('should fix non-integer month', () => {
    const invalid = { year: 2025, month: 1.5 };
    const result = sanitizeAgendaParams(invalid);
    expect(result.wasSanitized).toBe(true);
    expect(result.search.month).toBe(getCurrentMonth());
  });

  it('should fix invalid view', () => {
    const invalid = { view: 'invalid_view', year: 2025, month: 5 };
    const result = sanitizeAgendaParams(invalid);
    expect(result.wasSanitized).toBe(true);
    expect(result.search.view).toBe('month');
  });

  it('should remove invalid mode', () => {
    const invalid = { mode: 'hackerman', year: 2025, month: 5 };
    const result = sanitizeAgendaParams(invalid);
    expect(result.wasSanitized).toBe(true);
    expect(result.search.mode).toBeUndefined();
  });
});
