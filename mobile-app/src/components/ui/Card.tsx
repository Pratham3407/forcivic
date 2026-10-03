import React from "react";
import { Pressable, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { cx } from "../../utils/cx";

export type CardProps = {
  children: React.ReactNode;
  /** Presence turns the card into a single tappable surface. */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Content surface.
 *
 * Matches SocialIssueCard's shell: lowest surface, 1px outline border, 16
 * radius. As with the existing cards, the border is a hairline rather than a
 * shadow, so it stays legible in dark mode where a shadow would disappear.
 */
export default function Card({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
  className,
  style,
}: CardProps) {
  const shell = cx(
    "rounded-box border border-base-300 bg-base-100 p-4",
    onPress && "active:opacity-90",
    className,
  );

  if (!onPress) {
    return (
      <View testID={testID} className={shell} style={style}>
        {children}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      testID={testID}
      className={shell}
      style={style}
    >
      {children}
    </Pressable>
  );
}