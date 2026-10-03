// Priority visual system — single source of truth for how each priority tier
// looks across the app (PriorityChip badges + map markers).
//
// Two representations, because two things need different things from it:
//
//   tone / labelKey  what UI components should use. `tone` feeds Badge's
//                    token triples, so a chip follows the light/dark scheme
//                    instead of pinning hex. `labelKey` goes through t(), so
//                    the chip stops reading "URGENT" in a Hindi or Gujarati
//                    feed. The map.urgent / map.priority* keys already existed
//                    in all three locales, so this needed no new strings.
//
//   bg / text / border  the original literal hex, still needed by callers that
//                    have to hand a colour *value* to something that cannot
//                    take a class (the map sheet's priority pill). Kept so the
//                    markers can't drift from the chips.
import { COLORS } from './colors';

export const PRIORITY_VISUALS = {
  critical: {
    tone: 'error',
    labelKey: 'map.urgent',
    bg: COLORS.errorContainer,
    text: COLORS.onErrorContainer,
    border: COLORS.error,
  },
  high: {
    tone: 'warning',
    labelKey: 'map.priorityHigh',
    bg: '#ffddb8', // COLORS.warningBg — kept literal to match PriorityChip exactly
    text: COLORS.tertiary,
    border: COLORS.tertiary,
  },
  medium: {
    tone: 'primary',
    labelKey: 'map.priorityMedium',
    bg: COLORS.primaryFixed,
    text: COLORS.primary,
    border: COLORS.primary,
  },
  low: {
    tone: 'neutral',
    labelKey: 'map.priorityLow',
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
