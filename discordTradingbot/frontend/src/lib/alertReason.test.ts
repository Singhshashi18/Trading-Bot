import { describe, expect, it } from 'vitest';
import { explainAlertReason, shouldHighlightReason } from './alertReason';

describe('explainAlertReason', () => {
  it('explains commentary ignores', () => {
    const reason = explainAlertReason('No unambiguous actionable signal', 'Ignored');
    expect(reason.title).toMatch(/not a trade/i);
    expect(reason.tone).toBe('ignore');
  });

  it('explains missing positions', () => {
    const reason = explainAlertReason('Position not found for SPY', 'Rejected');
    expect(reason.code).toBe('no_position');
    expect(reason.summary).toMatch(/open position/i);
  });

  it('explains stale quotes', () => {
    expect(explainAlertReason('Stale or future quote', 'Rejected').code).toBe('stale_quote');
  });

  it('highlights reject-like statuses', () => {
    expect(shouldHighlightReason('Rejected')).toBe(true);
    expect(shouldHighlightReason('Ignored')).toBe(true);
    expect(shouldHighlightReason('Review required')).toBe(true);
    expect(shouldHighlightReason('Filled')).toBe(false);
  });
});
