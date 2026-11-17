export type DeskTone = 'running' | 'paused' | 'halt' | 'unknown';

export function deskTone(state?: string | null): DeskTone {
  const s = (state || '').toUpperCase();
  if (s === 'EMERGENCY_STOP' || s === 'PAUSED_CIRCUIT_BREAKER') return 'halt';
  if (s === 'PAUSED' || s.includes('PAUSE')) return 'paused';
  if (s === 'RUNNING' || s === 'ACTIVE') return 'running';
  return 'unknown';
}

export function toneDotClass(tone: DeskTone): string {
  switch (tone) {
    case 'running':
      return 'bg-[var(--gain)] animate-pulse-subtle';
    case 'paused':
      return 'bg-[var(--warn)]';
    case 'halt':
      return 'bg-[var(--loss)]';
    default:
      return 'bg-[var(--muted)]';
  }
}

export function toneTextClass(tone: DeskTone): string {
  switch (tone) {
    case 'running':
      return 'text-[var(--gain-text)]';
    case 'paused':
      return 'text-[var(--warn-text)]';
    case 'halt':
      return 'text-[var(--loss-text)]';
    default:
      return 'text-[var(--muted)]';
  }
}

export function formatDeskState(state?: string | null): string {
  if (!state) return 'Unknown';
  return state.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}
