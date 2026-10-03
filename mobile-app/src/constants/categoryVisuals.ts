import type { LucideIcon } from "lucide-react-native";
import {
  Bath,
  Building2,
  Bug,
  Construction,
  Droplets,
  ShieldAlert,
  TrafficCone,
  Trash2,
  Trees,
  TriangleAlert,
  Waves,
  Wind,
  Zap,
} from "../components/icons/lucide";
import { CATEGORIES } from "../shared/constants";

/**
 * Semantic tone names for a category. Each expands to a token triple in
 * `global.css` (solid / container / container-content), so a category picks up
 * light and dark values automatically instead of hardcoding hex per screen.
 */
export type CategoryTone =
  | "primary"
  | "secondary"
  | "accent"
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "error";

export type CategoryVisual = {
  icon: LucideIcon;
  tone: CategoryTone;
};

/**
 * Per-category icon and tone.
 *
 * The taxonomy itself (`id`, `name`, `department`, `severityScore`, `slaHours`)
 * stays in the generated `/shared/constants` — this file only adds presentation.
 * Four icons intentionally diverge from the generated `CATEGORIES[].icon`:
 *
 *   traffic_parking   Car        -> TrafficCone  (parking obstructions)
 *   public_health     HeartPulse -> Bug         (pests are the real subject)
 *   pollution         CloudRain  -> Wind        (air/noise, not just rain)
 *
 * Divergences are recorded in docs/agents.md Section 13.
 */
const CATEGORY_VISUALS: Record<string, CategoryVisual> = {
  roads_infra: { icon: Construction, tone: "primary" },
  sanitation_waste: { icon: Trash2, tone: "neutral" },
  water_supply: { icon: Droplets, tone: "info" },
  drainage_sewage: { icon: Waves, tone: "info" },
  electricity_lights: { icon: Zap, tone: "warning" },
  safety_hazards: { icon: TriangleAlert, tone: "error" },
  traffic_parking: { icon: TrafficCone, tone: "warning" },
  public_health: { icon: Bug, tone: "error" },
  parks_green: { icon: Trees, tone: "success" },
  pollution: { icon: Wind, tone: "neutral" },
  encroachment: { icon: Building2, tone: "warning" },
  public_amenities: { icon: Bath, tone: "accent" },
  vandalism: { icon: ShieldAlert, tone: "neutral" },
};

export const FALLBACK_CATEGORY_VISUAL: CategoryVisual = {
  icon: TriangleAlert,
  tone: "neutral",
};

/** Look up a category visual by `CATEGORIES[].id`. Never returns undefined. */
export function getCategoryVisual(
  categoryId?: string | null,
): CategoryVisual {
  if (!categoryId) return FALLBACK_CATEGORY_VISUAL;
  return CATEGORY_VISUALS[categoryId] ?? FALLBACK_CATEGORY_VISUAL;
}

/**
 * Class-name triples for a category's solid / container / container-content
 * text. The strings are written out in full rather than interpolated
 * (`text-${tone}`) because Tailwind's scanner only sees literal candidates.
 */
const TONE_CLASSES: Record<
  CategoryTone,
  { solid: string; container: string; content: string }
> = {
  primary: {
    solid: "text-primary",
    container: "bg-primary-container",
    content: "text-primary-container-content",
  },
  secondary: {
    solid: "text-secondary",
    container: "bg-secondary-container",
    content: "text-secondary-container-content",
  },
  accent: {
    solid: "text-accent",
    container: "bg-accent-container",
    content: "text-accent-container-content",
  },
  neutral: {
    solid: "text-neutral",
    container: "bg-neutral-container",
    content: "text-neutral-container-content",
  },
  info: {
    solid: "text-info",
    container: "bg-info-container",
    content: "text-info-container-content",
  },
  success: {
    solid: "text-success",
    container: "bg-success-container",
    content: "text-success-container-content",
  },
  warning: {
    solid: "text-warning",
    container: "bg-warning-container",
    content: "text-warning-container-content",
  },
  error: {
    solid: "text-error",
    container: "bg-error-container",
    content: "text-error-container-content",
  },
};

export function toneClasses(tone: CategoryTone): {
  solid: string;
  container: string;
  content: string;
} {
  return TONE_CLASSES[tone];
}

/** Stable token order for tests and for the docs hand-off table. */
export const CATEGORY_IDS: readonly string[] = CATEGORIES.map(
  (category) => category.id,
);

export const CATEGORY_TONES: Readonly<Record<string, CategoryTone>> =
  Object.fromEntries(
    Object.entries(CATEGORY_VISUALS).map(([id, visual]) => [id, visual.tone]),
  );