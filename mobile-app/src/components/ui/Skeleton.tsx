import React, { useEffect, useRef } from "react";
import { Animated, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { cx } from "../../utils/cx";

export type SkeletonProps = {
  width?: number | string;
  height?: number;
  circle?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Pulsing placeholder block.
 *
 * The app had no skeleton at all -- 18 sites reach for ActivityIndicator plus
 * text, which collapses a whole list into one centred spinner. `animationType`
 * stays with the loading spinner for now; this covers list placeholders, where
 * the shape of the content is worth hinting at.
 */
export default function Skeleton({
  width,
  height = 16,
  circle = false,
  className,
  style,
}: SkeletonProps) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.9] }) },
        style,
      ]}
    >
      <View
        style={{ width: width as ViewStyle["width"], height }}
        className={cx("bg-base-200", circle ? "rounded-full" : "rounded-badge", className)}
      />
    </Animated.View>
  );
}