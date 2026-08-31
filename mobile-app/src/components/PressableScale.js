import React, { useRef } from 'react';
import { Animated, Pressable } from 'react-native';

// Minimal press feedback: the wrapped content scales down on touch-down and
// springs back on release. Uses Pressable (tolerates multiple children) with
// the scale on the inner styled Animated.View so the caller's own layout
// (row/gap/etc.) is preserved.
export default function PressableScale({
  children,
  style,
  onPress,
  disabled,
  hitSlop,
  scaleTo = 0.96,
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
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => animateTo(scaleTo)}
      onPressOut={() => animateTo(1)}
      onPress={onPress}
    >
      <Animated.View style={[{ transform: [{ scale }] }, style]}>{children}</Animated.View>
    </Pressable>
  );
}