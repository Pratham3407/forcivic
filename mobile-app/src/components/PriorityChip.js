import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme/colors';

export default function PriorityChip({ score }) {
  let bg = COLORS.surfaceContainer;
  let text = COLORS.onSurfaceVariant;
  let label = 'Normal';

  if (score >= 4.5) {
    bg = COLORS.errorContainer;
    text = COLORS.onErrorContainer;
    label = 'URGENT';
  } else if (score >= 3.5) {
    bg = '#ffddb8';
    text = COLORS.tertiary;
    label = 'High';
  } else if (score >= 2.5) {
    bg = COLORS.primaryFixed;
    text = COLORS.primary;
    label = 'Medium';
  }

  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.md,
  },
  text: {
    ...FONTS.labelSm,
    fontWeight: '700',
  },
});
