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

// Saturated pin palette for map markers. Map pins need stronger contrast
// against the map background than the pale PRIORITY_VISUALS used on cards, so
// each tier gets a solid fill + white-ish glyph (mockup: critical = error red,
// high/medium = amber/trust-blue, low = muted neutral).
export const PIN_VISUALS = {
  critical: { bg: COLORS.error, fg: COLORS.onError, ring: COLORS.error },
  high: { bg: COLORS.tertiaryFixedDim, fg: COLORS.onSurface, ring: COLORS.tertiary },
  medium: { bg: COLORS.primaryContainer, fg: COLORS.onPrimary, ring: COLORS.primary },
  low: { bg: COLORS.surfaceContainerHighest, fg: COLORS.onSurfaceVariant, ring: COLORS.outline },
};

// Small non-color badge text shown on the marker (accessibility cue).
export function priorityBadgeText(key) {
  if (key === 'critical') return '!';
  if (key === 'high') return 'H';
  if (key === 'medium') return 'M';
  return 'L';
}
