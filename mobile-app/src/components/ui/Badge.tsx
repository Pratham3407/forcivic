import React from "react";
import { Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { cx } from "../../utils/cx";
import { toneClasses, type CategoryTone } from "../../constants/categoryVisuals";
import { useThemeColors } from "../../theme/ThemeProvider";
import type { TokenName } from "../../theme/palette";

export type BadgeProps = {
  label: string;
  /** Reuses the category tone vocabulary so status and category read alike. */
  tone?: CategoryTone;
  icon?: LucideIcon;
  uppercase?: boolean;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
};

/** The icon needs a colour value rather than a class. */
const TINT: Record<CategoryTone, TokenName> = {
  primary: "primary-container-content",
  secondary: "secondary-container-content",
  accent: "accent-container-content",
  neutral: "neutral-container-content",
  info: "info-container-content",
  success: "success-container-content",
  warning: "warning-container-content",
  error: "error-container-content",
};

/**
 * Compact status pill.
 *
 * Follows StatusBadge/PriorityChip: 8x3 padding, tight radius, bold small caps,
 * and `self-start` so a pill never stretches inside a flex row. Status text goes
 * through the caller (normally `t(...)`) so nothing here is English-locked --
 * PriorityChip's hardcoded "URGENT" is the bug this avoids repeating.
 */
export default function Badge({
  label,
  tone = "neutral",
  icon,
  uppercase = true,
  testID,
  className,
  style,
}: BadgeProps) {
  const colors = useThemeColors();
  const Glyph = icon;
  const classes = toneClasses(tone);
  const foreground = classes.content;

  return (
    <View
      testID={testID}
      className={cx(
        "self-start flex-row items-center gap-1 rounded-badge px-2 py-1",
        classes.container,
        className,
      )}
      style={style}
    >
      {Glyph ? <Glyph size={12} color={colors[TINT[tone]]} /> : null}
      <Text
        className={cx("text-eyebrow", foreground, uppercase && "uppercase")}
      >
        {label}
      </Text>
    </View>
  );
}