import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS, FONTS, SHADOWS } from '../theme/colors';
import Icon from './Icon';

export default function Header({ pincode, role, onRoleToggle }) {
  return (
    <View style={[styles.container, SHADOWS.card]}>
      <View style={styles.left}>
        <Icon name="location_on" size={22} color={COLORS.primary} />
        <Text style={styles.brand}>ForCivic</Text>
      </View>
      <TouchableOpacity style={styles.notifBtn} activeOpacity={0.7}>
        <Icon name="notifications" size={22} color={COLORS.onSurfaceVariant} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.outlineVariant,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brand: {
    ...FONTS.headlineMdMobile,
    color: COLORS.primary,
  },
  notifBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
