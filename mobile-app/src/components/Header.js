import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS, FONTS, SHADOWS } from '../theme/colors';
import Icon from './Icon';

// Global top bar. The bell opens the notifications screen; identity is the
// authenticated citizen, never a hardcoded role pill.
export default function Header({ pincode = '', userName = '', onOpenNotifications = null }) {
  return (
    <View style={[styles.container, SHADOWS.card]}>
      <View style={styles.left}>
        <Icon name="location_on" size={20} color={COLORS.primary} />
        <Text style={styles.brand}>ForLok</Text>
        {pincode ? <Text style={styles.pincode}>• {pincode}</Text> : null}
      </View>
      {userName ? <Text style={styles.userName} numberOfLines={1}>{userName}</Text> : null}
      <TouchableOpacity style={styles.notifBtn} onPress={onOpenNotifications} activeOpacity={0.7} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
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
    paddingHorizontal: 12,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.outlineVariant,
    gap: 8,
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  brand: { ...FONTS.headlineMdMobile, color: COLORS.primary },
  pincode: { ...FONTS.labelMd, color: COLORS.onSurfaceVariant },
  userName: { ...FONTS.labelMd, color: COLORS.onSurfaceVariant, flexShrink: 1, marginLeft: 'auto' },
  notifBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceContainerLow,
  },
});
