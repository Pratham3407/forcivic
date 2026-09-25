import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS, FONTS } from '../theme/colors';
import Icon from '../components/Icon';
import { useI18n } from '../i18n/LanguageContext';

export default function IssueNotFoundScreen({ onClose }) {
  const { t } = useI18n();
  return (
    <View style={styles.container}>
      <Icon name="search_off" size={64} color={COLORS.outline} />
      <Text style={styles.title}>{t('notFound.title')}</Text>
      <Text style={styles.sub}>{t('notFound.sub')}</Text>
      <TouchableOpacity style={styles.button} onPress={onClose} accessibilityRole="button">
        <Text style={styles.buttonText}>{t('notFound.back')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    backgroundColor: COLORS.surface,
    gap: 12,
  },
  title: {
    ...FONTS.headlineMd,
    color: COLORS.onSurface,
    textAlign: 'center',
  },
  sub: {
    ...FONTS.bodyMd,
    color: COLORS.onSurfaceVariant,
    textAlign: 'center',
  },
  button: {
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
  },
  buttonText: {
    ...FONTS.labelLg,
    color: '#ffffff',
  },
});