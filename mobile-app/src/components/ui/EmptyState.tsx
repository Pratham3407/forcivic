import React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { cx } from "../../utils/cx";
import { useThemeColors } from "../../theme/ThemeProvider";

export type EmptyStateProps = {
  /** Large glyph in a soft circle. Sized 56 by default. */
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  /** Usually a `<Button>`. */
  action?: React.ReactNode;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Centred "nothing here" panel.
 *
 * The recurring shape today is icon -> headlineSm title -> bodyMd subtitle ->
 * optional action (IssueNotFoundScreen, HomeScreen empty list,
 * NotificationsScreen, MapScreen overlay), so this just names it. All copy is
 * a prop: no English is baked in, callers pass `t(...)`.
 */
export default function EmptyState({
  icon: Glyph,
  title,
  subtitle,
  action,
  testID,
  className,
  style,
}: EmptyStateProps) {
  const colors = useThemeColors();

  return (
    <View
      testID={testID}
      className={cx(
        "w-full items-center gap-2 px-6 py-12",
        className,
      )}
      style={style}
    >
      {Glyph ? (
        <View className="mb-1 h-20 w-20 items-center justify-center rounded-full bg-base-200">
          <Glyph size={56} color={colors.muted} />
        </View>
      ) : null}

      <Text className="text-center text-title text-base-content">{title}</Text>

      {subtitle ? (
        <Text className="text-center text-body text-muted">{subtitle}</Text>
      ) : null}

      {action ? <View className="mt-3">{action}</View> : null}
    </View>
  );
}

export type LoadingStateProps = {
  label?: string;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Section-level busy panel. Keeps the label in the accessibility tree, which a
 * bare ActivityIndicator does not do.
 */
export function LoadingState({
  label,
  testID,
  className,
  style,
}: LoadingStateProps) {
  const colors = useThemeColors();

  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      accessible
      accessibilityLabel={label}
      className={cx("w-full items-center gap-3 px-6 py-10", className)}
      style={style}
    >
      <ActivityIndicator color={colors.primary} />
      {label ? <Text className="text-body text-muted">{label}</Text> : null}
    </View>
  );
}