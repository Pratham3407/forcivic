// Priority visual system — single source of truth for how each priority tier
// looks across the app (PriorityChip badges + map markers). Colors mirror the
// exact palette PriorityChip always used, so markers and chips can't drift.
import { COLORS } from './colors';

export const PRIORITY_VISUALS = {
  critical: {
    label: 'URGENT',
    bg: COLORS.errorContainer,
    text: COLORS.onErrorContainer,
    border: COLORS.error,
  },
  high: {
    label: 'High',
    bg: '#ffddb8', // COLORS.warningBg — kept literal to match PriorityChip exactly
    text: COLORS.tertiary,
    border: COLORS.tertiary,
  },
  medium: {
    label: 'Medium',
    bg: COLORS.primaryFixed,
    text: COLORS.primary,
    border: COLORS.primary,
  },
  low: {
    label: 'Low',
    bg: COLORS.surfaceContainer,
    text: COLORS.onSurfaceVariant,
    border: COLORS.outline,
  },
};

// Marker icon per tier (icon variation on top of color — not color-only).
export const PRIORITY_MARKER_ICONS = {
  critical: 'warning',
  high: 'warning',
  medium: 'construction',
  low: 'construction',
};

// Small non-color badge text shown on the marker (accessibility cue).
export function priorityBadgeText(key) {
  if (key === 'critical') return '!';
  if (key === 'high') return 'H';
  if (key === 'medium') return 'M';
  return 'L';
}
