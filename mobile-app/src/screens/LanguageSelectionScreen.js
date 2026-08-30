import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import { SUPPORTED_LANGUAGES, LANGUAGE_NAMES } from '../i18n';

// First-time language picker, shown before auth so the user can read the login
// screen in their own language. Also reusable from Profile (change language).
export default function LanguageSelectionScreen({ onSelect, titleKey }) {
  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.brand}>
          <View style={styles.logoCircle}>
            <Icon name="translate" size={34} color={COLORS.primary} />
          </View>
          <Text style={styles.appName}>ForLok</Text>
          <Text style={styles.tagline}>सरकारी सेवाएँ · Government Services · સરકારી સેવાઓ</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>{titleKey}</Text>

          {SUPPORTED_LANGUAGES.map((code) => {
            const meta = LANGUAGE_NAMES[code];
            return (
              <TouchableOpacity
                key={code}
                style={styles.langRow}
                onPress={() => onSelect(code)}
                activeOpacity={0.75}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <View style={styles.langCircle}>
                  <Text style={styles.langCircleText}>{code.toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.langLabel}>{meta.label}</Text>
                  <Text style={styles.langSub}>{meta.sub}</Text>
                </View>
                <Icon name="arrow_forward" size={20} color={COLORS.primary} />
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.footer}>ForLok · Smart Civic Grievance Platform</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  brand: { alignItems: 'center', marginBottom: 28 },
  logoCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: COLORS.primaryFixed,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  appName: { ...FONTS.headlineLgMobile, color: COLORS.primary },
  tagline: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 6, textAlign: 'center' },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    padding: 20,
    gap: 10,
    ...SHADOWS.card,
  },
  heading: { ...FONTS.headlineSm, color: COLORS.onSurface, marginBottom: 6 },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: COLORS.surfaceContainerLow,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant + '60',
  },
  langCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langCircleText: { ...FONTS.labelLg, color: COLORS.onPrimary, fontWeight: '700' },
  langLabel: { ...FONTS.bodyLg, color: COLORS.onSurface, fontWeight: '600' },
  langSub: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant },
  footer: { ...FONTS.labelSm, color: COLORS.outline, marginTop: 28, letterSpacing: 1 },
});
