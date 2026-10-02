import React from 'react';
import { View, StyleSheet } from 'react-native';
import { getIcon } from './icons/registry';
import { COLORS } from '../theme/colors';

/**
 * Legacy icon facade.
 *
 * Rendered as Material-style emoji/unicode `<Text>` before the redesign, which
 * meant the glyphs only resolved on devices that ship the matching emoji font —
 * they showed as tofu or fell back to a mismatched symbol everywhere else. It
 * now renders real Lucide vectors so an icon is pixel-identical on every
 * platform and scales cleanly.
 *
 * `name` still accepts the old Material-style keys (plus the missing
 * `error_outline` / `pin_drop` / `replay` and the shared `CATEGORIES[].icon`
 * values) so all 139 call sites keep working. New components should import the
 * Lucide component directly; this facade is retired once the screens stop
 * referencing it.
 */
export default function Icon({ name, size = 24, color = COLORS.onSurface, style }) {
  const Glyph = getIcon(name);
  return <Glyph size={size} color={color} style={style} />;
}

/** Icon centered in a soft circular container, sized off the glyph. */
export function IconBadge({ name, size = 24, color, bgColor, style, containerStyle }) {
  const diameter = Math.round(size * 1.6);
  return (
    <View
      style={[
        styles.badge,
        {
          width: diameter,
          height: diameter,
          borderRadius: size,
          backgroundColor: bgColor || COLORS.primaryFixed,
        },
        containerStyle,
        style,
      ]}
    >
      <Icon name={name} size={size} color={color || COLORS.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});