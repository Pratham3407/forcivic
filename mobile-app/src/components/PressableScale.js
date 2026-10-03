import React, { useRef } from 'react';
import { Animated, Pressable } from 'react-native';

// Minimal press feedback: the wrapped content scales down on touch-down and
// springs back on release. Uses Pressable (tolerates multiple children) with
// the scale on the inner styled Animated.View so the caller's own layout
// (row/gap/etc.) is preserved.
export default function PressableScale({
  children,
  style,
  className,
  onPress,
  disabled,
  hitSlop,
  scaleTo = 0.96,
  ...accessibility
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue) =>
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      friction: 6,
      tension: 220,
    }).start();

  return (
    <Pressable
      className={className}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => animateTo(scaleTo)}
      onPressOut={() => animateTo(1)}
      onPress={onPress}
      // Callers pass accessibilityRole/Label/State/hint; without this spread they
      // were silently dropped, which is how the map's filter chips and sheet
      // handle ended up unlabelled.
      {...accessibility}
    >
      {/* className is applied to the inner view alongside style so callers can
          use the semantic token layer. style stays supported for the overlay
          screens (Map) that still position with absolute z-index values. */}
      <Animated.View style={[{ transform: [{ scale }] }, style]} className={className}>
        {children}
      </Animated.View>
    </Pressable>
  );
}