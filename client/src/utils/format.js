export function formatCurrency(amount) {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN')}`;
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function toDateInputValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export const TEAM_COLOR_PRESETS = [
  '#F5B301',
  '#FFFFFF',
  '#22C55E',
  '#EF4444',
  '#A8A8A8',
  '#D97706',
  '#FACC15',
  '#16A34A',
];

export const PLAYER_ROLES = ['Batsman', 'Bowler', 'All-rounder', 'Wicketkeeper'];

export const CATEGORY_PRESETS = ['Marquee', 'Set A', 'Set B', 'Local', 'Guest'];

export const BATTING_STYLES = ['Right-hand bat', 'Left-hand bat'];

export const BOWLING_STYLES = [
  'None',
  'Right-arm fast',
  'Right-arm fast-medium',
  'Right-arm medium',
  'Right-arm offbreak',
  'Right-arm legbreak',
  'Left-arm fast',
  'Left-arm fast-medium',
  'Left-arm orthodox',
  'Left-arm wrist-spin',
];
