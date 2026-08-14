import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { FONTS, RADIUS } from '../theme/colors';
import { PRIORITY_VISUALS } from '../theme/priority';
import { getPriorityLevel } from '../utils/issueFilters';

export default function PriorityChip({ score }) {
  const level = getPriorityLevel(score);
  const visuals = PRIORITY_VISUALS[level.key];

  return (
    <View style={[styles.chip, { backgroundColor: visuals.bg }]}>
      <Text style={[styles.text, { color: visuals.text }]}>{visuals.label}</Text>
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
