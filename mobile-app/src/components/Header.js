import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, FONTS, RADIUS } from '../theme/colors';
import Icon from './Icon';

export default function Header({ pincode, role, onRoleToggle, unreadCount = 2 }) {
  return (
    <LinearGradient
      colors={[COLORS.primaryDark, COLORS.primary, COLORS.primaryContainer]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.container}
    >
      <View style={styles.leftSection}>
        <View style={styles.logoContainer}>
          <Text style={styles.logoText}>ForLok</Text>
        </View>
        <View style={styles.locationInfo}>
          <Text style={styles.locationLabel}>PINCODE</Text>
          <View style={styles.pincodeRow}>
            <Icon name="pin" size={11} />
            <Text style={styles.pincodeText}>{pincode} · Ranchi</Text>
          </View>
        </View>
      </View>

      <View style={styles.rightSection}>
        <TouchableOpacity style={styles.roleChip} onPress={onRoleToggle} activeOpacity={0.7}>
          <View style={[styles.roleDot, { backgroundColor: role === 'civilian' ? COLORS.lime : COLORS.info }]} />
          <Text style={styles.roleText}>{role === 'civilian' ? 'Citizen' : 'Admin'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.bellContainer} activeOpacity={0.7}>
          <Icon name="bell" size={16} />
          {unreadCount > 0 && (
            <View style={styles.unreadDot}>
              <Text style={styles.unreadText}>{unreadCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: Platform.OS === 'web' ? 14 : 48,
    paddingBottom: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoContainer: {
    backgroundColor: COLORS.lime,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.md,
  },
  logoText: {
    color: COLORS.primary,
    fontSize: 17,
    ...FONTS.headlineBold,
  },
  locationInfo: {},
  locationLabel: {
    color: 'rgba(134, 175, 153, 0.8)',
    fontSize: 9,
    ...FONTS.captionBold,
  },
  pincodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  pincodeText: {
    color: COLORS.textOnPrimary,
    fontSize: 13,
    ...FONTS.titleBold,
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  roleDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  roleText: {
    color: COLORS.textOnPrimary,
    fontSize: 12,
    ...FONTS.titleBold,
  },
  bellContainer: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  unreadDot: {
    position: 'absolute',
    top: 1,
    right: 1,
    backgroundColor: COLORS.critical,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  unreadText: {
    color: '#FFF',
    fontSize: 9,
    ...FONTS.captionBold,
  },
});
