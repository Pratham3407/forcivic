import React from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Languages, ArrowRight } from '../components/icons/lucide';
import { SUPPORTED_LANGUAGES, LANGUAGE_NAMES } from '../i18n';
import { useI18n } from '../i18n/LanguageContext';
import { COLORS as colors } from '../constants/colors';

export default function LanguageSelectionScreen({ onSelect, titleKey }) {
  const { t } = useI18n();
  const heading = titleKey ? (t(titleKey) || titleKey) : t('auth.selectLanguage');

  return (
    <View className="flex-1 bg-base-100">
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20 }} showsVerticalScrollIndicator={false}>
        <View className="mb-7 items-center">
          <View className="mb-3 h-20 w-20 items-center justify-center rounded-full bg-primary-container">
            <Languages size={36} color={colors.primary} />
          </View>
          <Text className="text-display text-primary">ForLok</Text>
          <Text className="mt-1 text-center text-body-sm text-muted">
            सरकारी सेवाएँ · Government Services · સરકારી સેવાઓ
          </Text>
        </View>

        <View className="w-full max-w-[420px] gap-2.5 rounded-sheet border border-base-300 bg-base-100 p-5 shadow-sm">
          <Text className="mb-1.5 text-title text-base-content">{heading}</Text>

          {SUPPORTED_LANGUAGES.map((code) => {
            const meta = LANGUAGE_NAMES[code];
            return (
              <Pressable
                key={code}
                className="flex-row items-center gap-3 rounded-field border border-base-300 bg-base-200 p-3.5 active:bg-base-300"
                onPress={() => onSelect(code)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityRole="button"
                accessibilityLabel={meta.label}
              >
                <View className="h-10 w-10 items-center justify-center rounded-full bg-primary">
                  <Text className="text-label font-bold text-primary-content">{code.toUpperCase()}</Text>
                </View>
                <View className="flex-1">
                  <Text className="text-body font-semibold text-base-content">{meta.label}</Text>
                  <Text className="text-eyebrow text-muted">{meta.sub}</Text>
                </View>
                <ArrowRight size={20} color={colors.primary} />
              </Pressable>
            );
          })}
        </View>

        <Text className="mt-7 text-center text-eyebrow text-muted">
          ForLok · Smart Civic Grievance Platform
        </Text>
      </ScrollView>
    </View>
  );
}
