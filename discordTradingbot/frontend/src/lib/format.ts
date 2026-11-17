/** Compact desk money: full dollars under 1M, otherwise $1.00M-style. */
export function money(value: string | number | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '$0.00';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      notation: 'compact',
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    }).format(n);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(n);
}

export function signedMoney(value: string | number | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '$0.00';
  const abs = money(Math.abs(n));
  if (n > 0) return `+${abs}`;
  if (n < 0) return n <= -1_000_000 ? money(n) : `-${abs.slice(1)}`;
  return abs;
}

export function lossRemaining(dailyPnl: string | number, dailyLossLimit: string | number): number {
  const pnl = Number(dailyPnl ?? 0);
  const limit = Number(dailyLossLimit ?? 0);
  return Math.max(0, limit + Math.min(0, pnl));
}

export function contractLabel(contract: {
  symbol: string;
  strike: string | number;
  expiry: string;
  contract_type: string;
}): string {
  const side = String(contract.contract_type || '').toUpperCase().startsWith('P') ? 'P' : 'C';
  return `${contract.symbol} ${contract.strike}${side} ${contract.expiry}`;
}
