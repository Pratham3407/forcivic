import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { SearchX } from '../components/icons/lucide';
import { useI18n } from '../i18n/LanguageContext';
import { COLORS as colors } from '../constants/colors';

export default function IssueNotFoundScreen({ onClose }) {
  const { t } = useI18n();

  return (
    <View className="flex-1 items-center justify-center gap-3 bg-base-100 px-8">
      <SearchX size={56} color={colors.muted} />
      <Text className="text-center text-headline text-base-content">{t('notFound.title')}</Text>
      <Text className="text-center text-body text-muted">{t('notFound.sub')}</Text>
      <Pressable
        className="mt-3 rounded-field bg-primary px-7 py-3 active:opacity-90"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('notFound.back')}
      >
        <Text className="text-center text-label font-bold text-primary-content">
          {t('notFound.back')}
        </Text>
      </Pressable>
    </View>
  );
}