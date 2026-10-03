import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { House, Map as MapIcon, CirclePlus, ClipboardList, User } from './icons/lucide';
import { useI18n } from '../i18n/LanguageContext';
import { useThemeColors } from '../theme/ThemeProvider';

// Direct Lucide components rather than the legacy <Icon name=...> facade: these
// are the same glyphs the registry was already resolving to, and the nav needs
// per-tab `selected` state on the control itself, which the facade has no slot
// for.
const TABS = [
  { key: 'feed', labelKey: 'tabs.home', Icon: House },
  { key: 'map', labelKey: 'tabs.map', Icon: MapIcon },
  { key: 'report', labelKey: 'tabs.report', Icon: CirclePlus, isFab: true },
  { key: 'my_issues', labelKey: 'tabs.issues', Icon: ClipboardList },
  { key: 'profile', labelKey: 'tabs.profile', Icon: User },
];

export default function BottomNav({ activeTab, onTabSelect }) {
  const { t } = useI18n();
  const colors = useThemeColors();

  return (
    <View className="h-16 flex-row items-center justify-around rounded-t-box border-t border-base-300 bg-base-100 px-3 pt-2">
      {TABS.map(({ key, labelKey, Icon: Glyph, isFab }) => {
        const isActive = activeTab === key;
        const label = t(labelKey);

        if (isFab) {
          return (
            <Pressable
              key={key}
              className="-mt-7 min-h-tap min-w-tap items-center"
              onPress={() => onTabSelect(key)}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isActive }}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={[colors.primary, colors['secondary']]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                className="h-14 w-14 items-center justify-center rounded-full border-4 border-base-100"
              >
                <Glyph size={28} color={colors['primary-content']} />
              </LinearGradient>
              <Text className="mt-0.5 text-eyebrow text-primary">{label}</Text>
            </Pressable>
          );
        }

        return (
          <Pressable
            key={key}
            className="min-h-tap min-w-tap items-center justify-center rounded-field px-3 active:opacity-70"
            onPress={() => onTabSelect(key)}
            accessibilityRole="button"
            // The nav tabs were unlabelled to a screen reader. The visible text
            // below is the label, so this is now redundant-but-correct rather
            // than missing.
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