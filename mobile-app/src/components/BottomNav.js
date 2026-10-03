import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { House, Map as MapIcon, CirclePlus, ClipboardList, User } from './icons/lucide';
import PressableScale from './PressableScale';
import { useI18n } from '../i18n/LanguageContext';
import { COLORS as colors } from '../constants/colors';

const TABS = [
  { key: 'feed', labelKey: 'tabs.home', Icon: House },
  { key: 'map', labelKey: 'tabs.map', Icon: MapIcon },
  { key: 'report', labelKey: 'tabs.report', Icon: CirclePlus, isFab: true },
  { key: 'my_issues', labelKey: 'tabs.issues', Icon: ClipboardList },
  { key: 'profile', labelKey: 'tabs.profile', Icon: User },
];

function useSafeBottomInset() {
  try {
    const insets = useSafeAreaInsets();
    return insets?.bottom ?? 0;
  } catch {
    return 0;
  }
}

export default function BottomNav({ activeTab, onTabSelect }) {
  const { t } = useI18n();
  const bottomInset = useSafeBottomInset();

  return (
    <View
      style={{ height: 64 + bottomInset, paddingBottom: bottomInset }}
      className="flex-row items-center justify-around rounded-t-box border-t border-base-300 bg-base-100 px-3"
    >
      {TABS.map(({ key, labelKey, Icon: Glyph, isFab }) => {
        const isActive = activeTab === key;
        const label = t(labelKey);

        if (isFab) {
          const isReportFlow = activeTab === 'report';
          return (
            <PressableScale
              key={key}
              className="min-h-tap min-w-tap items-center justify-center"
              onPress={() => onTabSelect(key)}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isActive }}
            >
              {isReportFlow ? (
                <View className="h-11 w-11 items-center justify-center rounded-full border border-base-300 bg-base-200">
                  <Glyph size={22} color={colors.muted} />
                </View>
              ) : (
                <View className="h-11 w-11 items-center justify-center rounded-full bg-primary shadow-sm">
                  <Glyph size={24} color={colors['primary-content']} />
                </View>
              )}
              <Text className={isReportFlow ? 'mt-0.5 text-eyebrow text-muted' : 'mt-0.5 text-eyebrow text-primary'}>
                {label}
              </Text>
            </PressableScale>
          );
        }

        return (
          <Pressable
            key={key}
            className="min-h-tap min-w-tap items-center justify-center rounded-field px-3 active:opacity-70"
            onPress={() => onTabSelect(key)}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: isActive }}
            activeOpacity={0.7}
          >
            <Glyph size={22} color={isActive ? colors.primary : colors.muted} />
            <Text className={isActive ? 'mt-0.5 text-eyebrow text-primary' : 'mt-0.5 text-eyebrow text-muted'}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}