import React, { useState } from "react";
import { Text, TextInput, View } from "react-native";
import type { TextInputProps } from "react-native";
import { cx } from "../../utils/cx";
import { useThemeColors } from "../../theme/ThemeProvider";

export type InputProps = TextInputProps & {
  label?: string;
  /** Validation message. Presence switches the field to its error treatment. */
  error?: string;
  hint?: string;
  /** Rendered inside the field, leading edge. Used by the search affordances. */
  left?: React.ReactNode;
  /** Rendered inside the field, trailing edge. Used by the geocode lookup action. */
  right?: React.ReactNode;
  containerClassName?: string;
};

/**
 * Labelled text field.
 *
 * Mirrors the hand-rolled `label` -> TextInput -> errorText block that every
 * screen repeats today (ReportIssueScreen, ProfileScreen, OnboardingScreen):
 * `FONTS.labelSm` label, 1px `outlineVariant` border, `surfaceContainerLowest`
 * fill, error text 6px below. Validation stays outside the component --
 * `src/utils/validation.js` returns bare booleans and the caller owns the
 * message -- so this only presents one.
 */
export default function Input({
  label,
  error,
  hint,
  left,
  right,
  multiline,
  containerClassName,
  className,
  style,
  onFocus,
  onBlur,
  ...rest
}: InputProps) {
  const [focused, setFocused] = useState(false);
  const invalid = !!error;
  const colors = useThemeColors();

  return (
    <View className={cx("w-full gap-1.5", containerClassName)}>
      {label ? (
        <Text className="text-label text-base-content">{label}</Text>
      ) : null}

      <View
        className={cx(
          "min-h-field flex-row items-center gap-2 rounded-field border bg-base-100 px-4",
          multiline ? "py-3" : "py-0",
          invalid ? "border-error" : "border-base-300",
          focused && !invalid ? "border-primary" : null,
        )}
      >
        {left}
        <TextInput
          className={cx(
            "flex-1 py-3 text-body text-base-content",
            multiline ? "min-h-[96px] text-left" : "text-left",
          )}
          // Dimmed rather than invisible, matching the outline colour the old
          // fields used. Both of these need values, not classes.
          placeholderTextColor={colors.muted}
          selectionColor={colors.primary}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={style}
          {...rest}
        />
        {right}
      </View>

      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          className="text-label text-error"
        >
          {error}
        </Text>
      ) : hint ? (
        <Text className="text-label text-muted">{hint}</Text>
      ) : null}
    </View>
  );
}