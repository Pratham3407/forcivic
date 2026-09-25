import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme/colors';
import { useI18n } from '../i18n/LanguageContext';

const STATUS_STYLES = {
  Reported: { bg: COLORS.primaryFixed, text: COLORS.primary },
  Acknowledged: { bg: COLORS.surfaceContainerHigh, text: COLORS.onSurface },
  Assigned: { bg: COLORS.surfaceContainerHigh, text: COLORS.onSurface },
  'In Progress': { bg: COLORS.secondaryContainer, text: COLORS.onSecondaryContainer },
  Resolved: { bg: COLORS.secondaryContainer, text: COLORS.onSecondaryContainer },
  'Verified/Closed': { bg: COLORS.secondaryContainer, text: COLORS.onSecondaryContainer },
  Flagged: { bg: COLORS.surfaceContainerHighest, text: COLORS.error },
};

const STATUS_KEY = {
  Reported: 'detail.statusReported',
  Acknowledged: 'detail.statusAcknowledged',
  Assigned: 'detail.statusAssigned',
  'In Progress': 'detail.statusInProgress',
  Resolved: 'detail.statusResolved',
  'Verified/Closed': 'detail.statusVerified',
  Flagged: 'detail.statusFlagged',
};

export default function StatusBadge({ status }) {
  const { t } = useI18n();
  const s = STATUS_STYLES[status] || STATUS_STYLES.Reported;
  const label = t(STATUS_KEY[status] || 'detail.statusReported');
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <Text style={[styles.text, { color: s.text }]}>
        {label}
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
