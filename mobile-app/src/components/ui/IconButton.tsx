import React from "react";
import { ActivityIndicator, Pressable } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { cx } from "../../utils/cx";
import { useThemeColors } from "../../theme/ThemeProvider";
import type { TokenName } from "../../theme/palette";

export type IconButtonVariant = "plain" | "filled" | "outline";
export type IconButtonShape = "rounded" | "circle";

export type IconButtonProps = {
  icon: LucideIcon;
  /**
   * Required. An icon-only control gives a screen reader nothing to announce,
   * and the app currently ships several unlabelled ones (nav tabs, map zoom,
   * card upvote/flag), so this primitive refuses to exist without one.
   */
  accessibilityLabel: string;
  onPress?: () => void;
  variant?: IconButtonVariant;
  shape?: IconButtonShape;
  /** Glyph size in px. The touch target stays 44x44 regardless. */
  size?: number;
  loading?: boolean;
  disabled?: boolean;
  tint?: TokenName;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
};

const CONTAINER: Record<IconButtonVariant, string> = {
  plain: "bg-transparent active:opacity-70",
  filled: "bg-primary-container active:opacity-80",
  outline: "border border-base-300 bg-base-100 active:border-primary",
};

const SHAPE: Record<IconButtonShape, string> = {
  rounded: "rounded-field",
  circle: "rounded-full",
};

const TINT_TOKEN: Record<IconButtonVariant, TokenName> = {
  plain: "base-content",
  filled: "primary-container-content",
  outline: "base-content",
};

export default function IconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  variant = "plain",
  shape = "rounded",
  size = 20,
  loading = false,
  disabled = false,
  tint,
  testID,
  className,
  style,
}: IconButtonProps) {
  const inert = disabled || loading;
  const colors = useThemeColors();
  const tintColor = colors[tint ?? TINT_TOKEN[variant]];

  return (
    <Pressable
      onPress={onPress}
      disabled={inert}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: inert, busy: loading }}
      testID={testID}
      className={cx(
        "min-h-[44px] min-w-[44px] items-center justify-center",
        CONTAINER[variant],
        SHAPE[shape],
        inert && "opacity-45",
        className,
      )}
      style={style}
    >
      {loading ? (
        <ActivityIndicator size="small" color={tintColor} />
      ) : (
        <Icon size={size} color={tintColor} />
      )}
    </Pressable>
  );
}