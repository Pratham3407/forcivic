import React from "react";
import { ActivityIndicator, Pressable, Text } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { cx } from "../../utils/cx";
import { useThemeColors } from "../../theme/ThemeProvider";
import type { TokenName } from "../../theme/palette";

export type ButtonVariant = "filled" | "outline" | "ghost" | "text" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  iconLeft?: LucideIcon;
  iconRight?: LucideIcon;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Every class string is written out in full. Tailwind's scanner only sees
 * literal candidates, so an interpolated `bg-${variant}` would compile to
 * nothing at runtime.
 */
const CONTAINER: Record<ButtonVariant, string> = {
  filled: "bg-primary active:opacity-90",
  outline: "border border-base-300 bg-base-100 active:border-primary",
  ghost: "bg-base-200 active:opacity-80",
  text: "bg-transparent active:opacity-70",
  danger: "bg-error active:opacity-90",
};

const LABEL: Record<ButtonVariant, string> = {
  filled: "text-primary-content",
  outline: "text-base-content",
  ghost: "text-base-content",
  text: "text-primary",
  danger: "text-error-content",
};

const CONTAINER_SIZE: Record<ButtonSize, string> = {
  sm: "min-h-[44px] gap-1.5 rounded-badge px-3",
  md: "min-h-[44px] gap-2 rounded-field px-4",
  lg: "min-h-[48px] gap-2 rounded-field px-5",
};

const LABEL_SIZE: Record<ButtonSize, string> = {
  sm: "text-label",
  md: "text-body-medium",
  lg: "text-body-medium",
};

const ICON_SIZE: Record<ButtonSize, number> = { sm: 16, md: 18, lg: 20 };

/** Token used for the icon and spinner, which need a colour value not a class. */
const TINT_TOKEN: Record<ButtonVariant, TokenName> = {
  filled: "primary-content",
  outline: "base-content",
  ghost: "base-content",
  text: "primary",
  danger: "error-content",
};

/**
 * Filled/outline/ghost/text/danger action button.
 *
 * Disabled state dims with opacity rather than swapping `backgroundColor`,
 * which is the convention already used by `ReportIssueScreen` (`btnDisabled`)
 * and `ProfileScreen`. While `loading`, the leading icon is replaced by a
 * spinner in place so the button keeps a stable width and its label stays
 * legible for screen readers.
 */
export default function Button({
  label,
  onPress,
  variant = "filled",
  size = "md",
  loading = false,
  disabled = false,
  fullWidth = false,
  iconLeft,
  iconRight,
  accessibilityLabel,
  accessibilityHint,
  testID,
  className,
  style,
}: ButtonProps) {
  const inert = disabled || loading;
  const tint = LABEL[variant];
  const colors = useThemeColors();
  const tintColor = colors[TINT_TOKEN[variant]];
  const LeftIcon = iconLeft;
  const RightIcon = iconRight;

  return (
    <Pressable
      onPress={onPress}
      disabled={inert}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inert, busy: loading }}
      testID={testID}
      className={cx(
        "flex-row items-center justify-center",
        fullWidth && "self-stretch",
        inert && "opacity-45",
        CONTAINER[variant],
        CONTAINER_SIZE[size],
        className,
      )}
      style={style}
    >
      {loading ? (
        <ActivityIndicator size="small" color={tintColor} />
      ) : LeftIcon ? (
        <LeftIcon size={ICON_SIZE[size]} color={tintColor} />
      ) : null}
      <Text numberOfLines={1} className={cx(LABEL_SIZE[size], tint)}>
        {label}
      </Text>
      {!loading && RightIcon ? (
        <RightIcon size={ICON_SIZE[size]} color={tintColor} />
      ) : null}
    </Pressable>
  );
}