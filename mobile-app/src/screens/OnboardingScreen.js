import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Image, ScrollView } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';

export default function OnboardingScreen({ onComplete }) {
  const [phone, setPhone] = useState('');

  return (
    <View style={styles.root}>
      {/* Indian Tricolor Bar */}
      <View style={styles.tricolor}>
        <View style={[styles.triStripe, { backgroundColor: COLORS.flagSaffron }]} />
        <View style={[styles.triStripe, { backgroundColor: COLORS.flagWhite }]} />
        <View style={[styles.triStripe, { backgroundColor: COLORS.flagGreen }]} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Logo & Branding */}
        <View style={styles.brandSection}>
          <View style={styles.logoCircle}>
            <Icon name="account_balance" size={36} color={COLORS.primary} />
          </View>
          <Text style={styles.appName}>ForCivic</Text>
          <Text style={styles.tagline}>
            Empowering Citizens. Strengthening Communities.
          </Text>
        </View>

        {/* Login Card */}
        <View style={[styles.loginCard, SHADOWS.card]}>
          {/* Phone Input */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Mobile Number</Text>
            <View style={styles.phoneRow}>
              <Text style={styles.countryCode}>+91</Text>
              <TextInput
                style={styles.phoneInput}
                placeholder="Enter 10-digit number"
                placeholderTextColor={COLORS.outline + '80'}
                value={phone}
                onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 10))}
                keyboardType="phone-pad"
                maxLength={10}
              />
            </View>
          </View>

          {/* Request OTP Button */}
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => onComplete('civilian', '834001')}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Request OTP</Text>
            <Icon name="arrow_forward" size={18} color={COLORS.onPrimary} />
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Aadhaar Login */}
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => onComplete('civilian', '834001')}
            activeOpacity={0.85}
          >
            <Icon name="verified_user" size={20} color={COLORS.onSurface} />
            <Text style={styles.secondaryBtnText}>Login with Aadhaar</Text>
          </TouchableOpacity>

          {/* Trust Indicator */}
          <View style={styles.trustSection}>
            <View style={styles.trustIcon}>
              <Icon name="verified_user" size={18} color={COLORS.secondary} />
            </View>
            <View style={styles.trustContent}>
              <Text style={styles.trustTitle}>Government Identity Verified</Text>
              <Text style={styles.trustDesc}>
                Your session is protected by end-to-end 256-bit encryption.
              </Text>
            </View>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <View style={styles.footerLinks}>
            <Text style={styles.footerLink}>Terms of Service</Text>
            <View style={styles.footerDot} />
            <Text style={styles.footerLink}>Privacy Policy</Text>
          </View>
          <View style={styles.footerSecure}>
            <Icon name="lock" size={14} color={COLORS.onSurfaceVariant} />
            <Text style={styles.footerSecureText}>Secure Government Gateway v2.4.0</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  tricolor: {
    flexDirection: 'row',
    height: 4,
  },
  triStripe: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    paddingTop: 40,
    paddingBottom: 24,
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: COLORS.primaryFixed,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  appName: {
    ...FONTS.headlineLgMobile,
    color: COLORS.primary,
  },
  tagline: {
    ...FONTS.bodyMd,
    color: COLORS.onSurfaceVariant,
    textAlign: 'center',
    maxWidth: 280,
    marginTop: 4,
  },
  loginCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    padding: 24,
    gap: 16,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    ...FONTS.labelLg,
    color: COLORS.onSurface,
    paddingLeft: 4,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  countryCode: {
    ...FONTS.bodyMd,
    color: COLORS.onSurfaceVariant,
    paddingLeft: 12,
    paddingRight: 4,
  },
  phoneInput: {
    flex: 1,
    ...FONTS.bodyLg,
    color: COLORS.onSurface,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  primaryBtn: {
    height: 48,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    ...FONTS.labelLg,
    color: COLORS.onPrimary,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.outlineVariant,
  },
  dividerText: {
    ...FONTS.labelSm,
    color: COLORS.outline,
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  secondaryBtn: {
    height: 48,
    backgroundColor: COLORS.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  secondaryBtnText: {
    ...FONTS.labelLg,
    color: COLORS.onSurface,
  },
  trustSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 8,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.outlineVariant + '50',
  },
  trustIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.secondary + '18',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustContent: {
    flex: 1,
    gap: 2,
  },
  trustTitle: {
    ...FONTS.labelMd,
    color: COLORS.onSurface,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  trustDesc: {
    ...FONTS.labelSm,
    color: COLORS.onSurfaceVariant,
    lineHeight: 16,
  },
  footer: {
    alignItems: 'center',
    marginTop: 20,
    gap: 8,
  },
  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  footerLink: {
    ...FONTS.labelMd,
    color: COLORS.primary,
  },
  footerDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.outlineVariant,
  },
  footerSecure: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    opacity: 0.6,
  },
  footerSecureText: {
    ...FONTS.labelSm,
    color: COLORS.onSurfaceVariant,
  },
});
