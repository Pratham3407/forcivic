import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS, FONTS, SHADOWS, RADIUS } from '../theme/colors';
import Icon from './Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { useI18n } from '../i18n/LanguageContext';

const TABS = [
  { key: 'feed', labelKey: 'tabs.home', icon: 'home' },
  { key: 'map', labelKey: 'tabs.map', icon: 'map' },
  { key: 'report', labelKey: 'tabs.report', icon: 'add_circle', isFab: true },
  { key: 'my_issues', labelKey: 'tabs.issues', icon: 'assignment' },
  { key: 'profile', labelKey: 'tabs.profile', icon: 'person' },
];

export default function BottomNav({ activeTab, onTabSelect }) {
  const { t } = useI18n();
  return (
    <View style={[styles.container, SHADOWS.nav]}>
      {TABS.map((tab) => {
        const isActive = activeTab === tab.key;

        if (tab.isFab) {
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.fabWrapper}
              onPress={() => onTabSelect(tab.key)}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={[COLORS.gradientStart, COLORS.gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.fab}
              >
                <Icon name={tab.icon} size={28} color={COLORS.onPrimary} />
              </LinearGradient>
              <Text style={[styles.fabLabel, isActive && styles.activeLabel]}>
                {t(tab.labelKey)}
              </Text>
            </TouchableOpacity>
          );
        }

        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.tab}
            onPress={() => onTabSelect(tab.key)}
            activeOpacity={0.7}
          >
            <Icon
              name={tab.icon}
              size={22}
              color={isActive ? COLORS.primary : COLORS.onSurfaceVariant}
            />
            <Text style={[styles.label, isActive && styles.activeLabel]}>
              {t(tab.labelKey)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: COLORS.surfaceContainerLowest,
    borderTopWidth: 1,
    borderTopColor: COLORS.outlineVariant,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 12,
  },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  label: {
    ...FONTS.labelSm,
    color: COLORS.onSurfaceVariant,
    marginTop: 2,
  },
  activeLabel: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  fabWrapper: {
    alignItems: 'center',
    marginTop: -28,
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: COLORS.bg,
  },
  fabLabel: {
    ...FONTS.labelSm,
    color: COLORS.primary,
    fontWeight: '700',
    marginTop: 2,
  },
});
