export type AlertReason = {
  code: string;
  title: string;
  summary: string;
  tone: 'reject' | 'ignore' | 'review' | 'info' | 'ok';
};

type Rule = { match: RegExp | string; code: string; title: string; summary: string; tone: AlertReason['tone'] };

const RULES: Rule[] = [
  {
    match: /No unambiguous actionable signal/i,
    code: 'commentary',
    title: 'Not a trade alert',
    summary: 'Message looked like commentary or chat — no clear buy/sell/trim instruction was found.',
    tone: 'ignore',
  },
  {
    match: /Alert timestamp is stale or in the future/i,
    code: 'stale_alert',
    title: 'Alert too old',
    summary: 'The Discord message timestamp was outside the allowed age window, so it was skipped for safety.',
    tone: 'reject',
  },
  {
    match: /Stale or future quote/i,
    code: 'stale_quote',
    title: 'Market quote too old',
    summary: 'Broker quote was stale (or timed oddly). Entries are blocked until a fresh quote is available.',
    tone: 'reject',
  },
  {
    match: /Option spread exceeds tolerance/i,
    code: 'wide_spread',
    title: 'Spread too wide',
    summary: 'Bid/ask spread was wider than the risk tolerance, so the entry was blocked.',
    tone: 'reject',
  },
  {
    match: /Expired contract/i,
    code: 'expired',
    title: 'Contract expired',
    summary: 'That option expiry is already past — cannot open a new position on it.',
    tone: 'reject',
  },
  {
    match: /Contract not found in option chain|Option contract is missing|not tradable|Requested option has no broker quote/i,
    code: 'not_tradable',
    title: 'Contract not tradable',
    summary: 'Broker could not find a tradable option matching the alert (wrong strike/expiry, or liquidate-only).',
    tone: 'reject',
  },
  {
    match: /liquidate-only/i,
    code: 'liquidate_only',
    title: 'Liquidate-only contract',
    summary: 'Broker marks this option liquidate-only — new entries are blocked; exits may still work.',
    tone: 'reject',
  },
  {
    match: /Position not found/i,
    code: 'no_position',
    title: 'No matching position',
    summary: 'Trim / stop / exit needs an open position. None matched this symbol (already flat or never filled).',
    tone: 'reject',
  },
  {
    match: /Follow-up requires exactly one unambiguous open position|Multiple open positions/i,
    code: 'ambiguous_position',
    title: 'Ambiguous position',
    summary: 'More than one open position could match this follow-up. Bot needs a clearer contract target.',
    tone: 'reject',
  },
  {
    match: /Duplicate signal|Persistent duplicate/i,
    code: 'duplicate',
    title: 'Duplicate alert',
    summary: 'Same trade signal was already handled recently — skipped to avoid double-ordering.',
    tone: 'reject',
  },
  {
    match: /Maximum concurrent positions reached/i,
    code: 'max_positions',
    title: 'Position limit reached',
    summary: 'Already at the max open-position cap. Flatten or raise the limit in Settings before new entries.',
    tone: 'reject',
  },
  {
    match: /Insufficient position budget or cash/i,
    code: 'budget',
    title: 'Not enough buying power',
    summary: 'Cash or per-trade budget ($5k cap) was not enough to size this entry safely.',
    tone: 'reject',
  },
  {
    match: /Entries blocked:/i,
    code: 'bot_blocked',
    title: 'Bot not accepting entries',
    summary: 'Engine is paused, in emergency stop, or latched. Resume only after checking Cockpit state.',
    tone: 'reject',
  },
  {
    match: /Entry pending; await broker reconciliation/i,
    code: 'pending_entry',
    title: 'Waiting on broker',
    summary: 'An entry is still pending reconciliation. New overlapping actions are blocked until it settles.',
    tone: 'reject',
  },
  {
    match: /Order already pending for this position/i,
    code: 'pending_order',
    title: 'Order already working',
    summary: 'A working order already exists for this position — wait for fill/cancel before another action.',
    tone: 'reject',
  },
  {
    match: /No executable bid/i,
    code: 'no_bid',
    title: 'No bid to exit',
    summary: 'Could not exit — broker quote had no usable bid at decision time.',
    tone: 'reject',
  },
  {
    match: /Slippage allowance exceeded/i,
    code: 'slippage',
    title: 'Price moved too far',
    summary: 'Market price was outside the allowed slippage vs the alert limit — order not sent.',
    tone: 'reject',
  },
  {
    match: /Live trading is disabled|Webull credentials|Webull connection|Webull:/i,
    code: 'broker',
    title: 'Broker / credentials issue',
    summary: 'Webull rejected the request or live trading flags/credentials are not ready.',
    tone: 'review',
  },
  {
    match: /Database interruption|Execution failed|RECONCILIATION|Review required|inspect/i,
    code: 'review',
    title: 'Needs manual review',
    summary: 'Something interrupted processing. Check broker orders before retrying — not auto-replayed.',
    tone: 'review',
  },
  {
    match: /Broker status:/i,
    code: 'broker_status',
    title: 'Broker reported status',
    summary: 'Order reached the broker; status above reflects the latest broker response.',
    tone: 'info',
  },
  {
    match: /Parsed; risk and execution/i,
    code: 'parsed',
    title: 'Parsed — checking risk',
    summary: 'Alert was understood; risk and broker checks are/were next.',
    tone: 'info',
  },
  {
    match: /Durably queued|Parsing alert|Processing/i,
    code: 'queued',
    title: 'In progress',
    summary: 'Alert is queued or being parsed. Refresh if this stays stuck.',
    tone: 'info',
  },
  {
    match: /Position-management directive applied/i,
    code: 'applied',
    title: 'Directive applied',
    summary: 'Trim / stop / exit instruction was applied to an open position.',
    tone: 'ok',
  },
];

function matches(rule: Rule, text: string): boolean {
  return typeof rule.match === 'string' ? text.includes(rule.match) : rule.match.test(text);
}

export function explainAlertReason(note: string, status?: string): AlertReason {
  const text = (note || '').trim();
  for (const rule of RULES) {
    if (text && matches(rule, text)) {
      return {
        code: rule.code,
        title: rule.title,
        summary: rule.summary,
        tone: rule.tone,
      };
    }
  }

  const normalized = (status || '').toLowerCase();
  if (normalized === 'ignored') {
    return {
      code: 'ignored',
      title: 'Ignored',
      summary: text || 'Treated as non-actionable (usually commentary).',
      tone: 'ignore',
    };
  }
  if (normalized === 'rejected') {
    return {
      code: 'rejected',
      title: 'Rejected',
      summary: text || 'Risk or broker checks blocked this alert.',
      tone: 'reject',
    };
  }
  if (normalized.includes('review')) {
    return {
      code: 'review',
      title: 'Needs review',
      summary: text || 'Manual inspection recommended before retrying.',
      tone: 'review',
    };
  }
  if (['filled', 'ordered', 'applied', 'queued', 'parsed', 'processing'].includes(normalized)) {
    return {
      code: 'ok',
      title: status || 'OK',
      summary: text || 'No rejection — see status chip.',
      tone: 'ok',
    };
  }
  return {
    code: 'unknown',
    title: status || 'Update',
    summary: text || 'No additional detail stored for this alert.',
    tone: 'info',
  };
}

export function shouldHighlightReason(status: string): boolean {
  const s = status.toLowerCase();
  return s === 'rejected' || s === 'ignored' || s.includes('review') || s === 'blocked';
}
