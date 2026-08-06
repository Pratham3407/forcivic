import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme/colors';
import Icon from './Icon';

const TAB_CONFIG = [
  { id: 'feed', label: 'Feed', icon: 'feed' },
  { id: 'map', label: 'Map', icon: 'map' },
  { id: 'report', label: 'Report', icon: 'report', isPrimary: true },
  { id: 'my_issues', label: 'Timeline', icon: 'timeline' },
  { id: 'profile', label: 'Profile', icon: 'profile' },
];

export default function BottomNav({ activeTab, onTabSelect }) {
  return (
    <View style={styles.outerContainer}>
      <View style={styles.navContainer}>
        {TAB_CONFIG.map((tab) => {
          const isActive = activeTab === tab.id;

          if (tab.isPrimary) {
            return (
              <TouchableOpacity
                key={tab.id}
                style={styles.fabContainer}
                onPress={() => onTabSelect(tab.id)}
                activeOpacity={0.8}
              >
                <View style={styles.fab}>
                  <Icon name="camera" size={16} />
                  <Text style={styles.fabLabel}>Report</Text>
                </View>
              </TouchableOpacity>
            );
          }

          return (
            <TouchableOpacity
              key={tab.id}
              style={styles.tabItem}
              onPress={() => onTabSelect(tab.id)}
              activeOpacity={0.7}
            >
              <Icon
                name={tab.icon}
                size={18}
                style={{ opacity: isActive ? 1 : 0.5 }}
              />
              <Text style={[styles.tabLabel, isActive && styles.activeLabel]}>
                {tab.label}
              </Text>
              {isActive && <View style={styles.activeBar} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.slateBorder,
    paddingBottom: Platform.OS === 'ios' ? 20 : 4,
  },
  navContainer: {
    flexDirection: 'row',
    height: 58,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 4,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    position: 'relative',
  },
  tabLabel: {
    fontSize: 10,
    color: COLORS.textLow,
    marginTop: 3,
    ...FONTS.bodyMedium,
  },
  activeLabel: {
    color: COLORS.primary,
    ...FONTS.titleBold,
  },
  activeBar: {
    position: 'absolute',
    bottom: 0,
    width: 20,
    height: 3,
    backgroundColor: COLORS.lime,
    borderRadius: 2,
  },
  fabContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
  },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: RADIUS.full,
    borderWidth: 2.5,
    borderColor: COLORS.lime,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(0,0,0,0.18)' },
      default: { elevation: 6 },
    }),
  },
  fabLabel: {
    color: COLORS.textOnPrimary,
    fontSize: 13,
    ...FONTS.headlineBold,
  },
});
