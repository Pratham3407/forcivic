import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme/colors';

const STATUS_STYLES = {
  Reported: { bg: COLORS.primaryFixed, text: COLORS.primary },
  Acknowledged: { bg: COLORS.surfaceContainerHigh, text: COLORS.onSurface },
  Assigned: { bg: COLORS.surfaceContainerHigh, text: COLORS.onSurface },
  'In Progress': { bg: COLORS.secondaryContainer, text: COLORS.onSecondaryContainer },
  Resolved: { bg: COLORS.secondaryContainer, text: COLORS.onSecondaryContainer },
  'Verified/Closed': { bg: COLORS.secondaryContainer, text: COLORS.onSecondaryContainer },
};

export default function StatusBadge({ status }) {
  const s = STATUS_STYLES[status] || STATUS_STYLES.Reported;
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <Text style={[styles.text, { color: s.text }]}>
        {status}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  text: {
    ...FONTS.labelSm,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
});
