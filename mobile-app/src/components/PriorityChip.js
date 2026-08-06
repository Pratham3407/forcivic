import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme/colors';

export default function PriorityChip({ score = 3.0, isSafetyHazard = false }) {
  let bgColor, textColor, label, icon;

  if (isSafetyHazard || score >= 4.8) {
    bgColor = COLORS.criticalBg;
    textColor = COLORS.critical;
    label = 'CRITICAL';
    icon = '🚨';
  } else if (score >= 4.0) {
    bgColor = '#FFF7ED';
    textColor = '#C2410C';
    label = 'HIGH';
    icon = '🔥';
  } else if (score >= 3.0) {
    bgColor = COLORS.warningBg;
    textColor = COLORS.warning;
    label = 'MEDIUM';
    icon = '⚡';
  } else {
    bgColor = COLORS.successBg;
    textColor = COLORS.success;
    label = 'LOW';
    icon = '●';
  }

  return (
    <View style={[styles.container, { backgroundColor: bgColor, borderColor: textColor + '20' }]}>
      <Text style={styles.icon}>{icon}</Text>
      <Text style={[styles.score, { color: textColor }]}>{score.toFixed(1)}</Text>
      <Text style={[styles.label, { color: textColor }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    gap: 4,
    borderWidth: 1,
  },
  icon: {
    fontSize: 10,
  },
  score: {
    fontSize: 11,
    fontFamily: 'monospace',
    ...FONTS.captionBold,
  },
  label: {
    fontSize: 9,
    ...FONTS.captionBold,
  },
});
