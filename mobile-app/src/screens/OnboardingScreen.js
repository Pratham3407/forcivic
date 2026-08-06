import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';

export default function OnboardingScreen({ onComplete }) {
  const [selectedRole, setSelectedRole] = useState('civilian');
  const [pincode, setPincode] = useState('834001');

  const roles = [
    {
      id: 'civilian',
      title: 'Citizen Reporter',
      subtitle: 'Report civic issues, upvote community reports, earn civic points, and track resolutions transparently.',
      icon: '🏛️',
      accent: COLORS.lime,
    },
    {
      id: 'district_admin',
      title: 'District Admin',
      subtitle: 'Manage local workload, assign field workers, respond to escalations, enforce SLA deadlines.',
      icon: '🏢',
      accent: COLORS.info,
    },
    {
      id: 'city_admin',
      title: 'City Admin',
      subtitle: 'State-wide oversight, cross-district reassignment, SLA breach enforcement & analytics.',
      icon: '🌐',
      accent: '#8B5CF6',
    },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      {/* Hero Section */}
      <LinearGradient
        colors={[COLORS.primaryDark, COLORS.primary, COLORS.primaryContainer]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroSection}
      >
        <View style={styles.govBadge}>
          <Text style={styles.govBadgeText}>🇮🇳  Government of Jharkhand · SIH25031</Text>
        </View>

        <Text style={styles.heroTitle}>ForLok</Text>
        <Text style={styles.heroTagline}>Transparent Civic Issue{'\n'}Resolution Engine</Text>

        <View style={styles.heroDivider} />

        <Text style={styles.heroDesc}>
          Close the loop between "a citizen notices a broken city" and "the city government fixes it with verifiable proof."
        </Text>

        <View style={styles.statsRow}>
          {[
            { val: '1,240+', label: 'Issues Resolved' },
            { val: '8 hrs', label: 'Avg Resolution' },
            { val: '98%', label: 'Satisfaction' },
          ].map((s, i) => (
            <View key={i} style={styles.statItem}>
              <Text style={styles.statVal}>{s.val}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>

      {/* Role Selection */}
      <View style={styles.section}>
        <Text style={styles.sectionHeader}>SELECT YOUR ACCESS ROLE</Text>

        {roles.map((r) => {
          const isSelected = selectedRole === r.id;
          return (
            <TouchableOpacity
              key={r.id}
              style={[styles.roleCard, isSelected && { borderColor: r.accent }]}
              onPress={() => setSelectedRole(r.id)}
              activeOpacity={0.85}
            >
              <View style={styles.roleCardTop}>
                <View style={[styles.roleIconBg, { backgroundColor: r.accent + '15' }]}>
                  <Text style={{ fontSize: 22 }}>{r.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.roleTitle}>{r.title}</Text>
                </View>
                {isSelected && (
                  <View style={[styles.roleCheck, { backgroundColor: r.accent }]}>
                    <Text style={styles.roleCheckIcon}>✓</Text>
                  </View>
                )}
              </View>
              <Text style={styles.roleSubtitle}>{r.subtitle}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Pincode Setup */}
      <View style={styles.section}>
        <Text style={styles.sectionHeader}>DEFAULT LOCATION PINCODE</Text>
        <View style={styles.pincodeCard}>
          <View style={styles.pincodeInputRow}>
            <Icon name="pin" size={16} />
            <TextInput
              style={styles.pincodeInput}
              value={pincode}
              onChangeText={setPincode}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="Enter Pincode"
              placeholderTextColor={COLORS.textLow}
            />
          </View>
          <View style={styles.quickPincodes}>
            {[
              { code: '834001', city: 'Ranchi' },
              { code: '831001', city: 'Jamshedpur' },
              { code: '826001', city: 'Dhanbad' },
            ].map((p) => (
              <TouchableOpacity
                key={p.code}
                style={[styles.quickChip, pincode === p.code && styles.quickChipActive]}
                onPress={() => setPincode(p.code)}
              >
                <Text style={[styles.quickChipText, pincode === p.code && styles.quickChipTextActive]}>
                  {p.city} ({p.code})
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

      {/* CTA Button */}
      <TouchableOpacity
        style={styles.ctaButton}
        onPress={() => onComplete(selectedRole, pincode)}
        activeOpacity={0.85}
      >
        <LinearGradient
          colors={[COLORS.primary, COLORS.primaryContainer]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.ctaGradient}
        >
          <Text style={styles.ctaText}>Enter ForLok Civic Platform</Text>
          <Text style={styles.ctaArrow}>→</Text>
        </LinearGradient>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: { paddingBottom: 40 },
  heroSection: {
    padding: 24,
    paddingTop: Platform.OS === 'web' ? 40 : 56,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
  },
  govBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  govBadgeText: { color: COLORS.lime, fontSize: 11, ...FONTS.captionBold },
  heroTitle: { color: '#FFF', fontSize: 42, ...FONTS.headlineBold, marginBottom: 2 },
  heroTagline: { color: COLORS.lime, fontSize: 18, ...FONTS.titleBold, lineHeight: 24 },
  heroDivider: {
    height: 2,
    width: 40,
    backgroundColor: COLORS.lime,
    borderRadius: 1,
    marginVertical: 16,
  },
  heroDesc: { color: 'rgba(255,255,255,0.7)', fontSize: 13, lineHeight: 20 },
  statsRow: {
    flexDirection: 'row',
    marginTop: 20,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: RADIUS.lg,
    padding: 14,
    gap: 8,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statVal: { color: COLORS.lime, fontSize: 18, ...FONTS.headlineBold },
  statLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 10, marginTop: 2, ...FONTS.captionBold },
  section: { paddingHorizontal: 16, marginTop: 24 },
  sectionHeader: {
    fontSize: 11,
    color: COLORS.textLow,
    marginBottom: 12,
    ...FONTS.captionBold,
  },
  roleCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 10,
    borderWidth: 2,
    borderColor: COLORS.slateBorder,
    ...SHADOWS.card,
  },
  roleCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  roleIconBg: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleTitle: { fontSize: 16, color: COLORS.textHigh, ...FONTS.titleBold },
  roleCheck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleCheckIcon: { color: '#FFF', fontSize: 13, ...FONTS.headlineBold },
  roleSubtitle: { fontSize: 12, color: COLORS.textMid, lineHeight: 18 },
  pincodeCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    ...SHADOWS.card,
  },
  pincodeInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: COLORS.slateBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  pincodeInput: {
    flex: 1,
    fontSize: 16,
    color: COLORS.textHigh,
    ...FONTS.titleBold,
  },
  quickPincodes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceDim,
  },
  quickChipActive: { backgroundColor: COLORS.primary },
  quickChipText: { fontSize: 12, color: COLORS.textMid, ...FONTS.bodyMedium },
  quickChipTextActive: { color: COLORS.textOnPrimary },
  ctaButton: { marginHorizontal: 16, marginTop: 28, borderRadius: RADIUS.lg, overflow: 'hidden' },
  ctaGradient: {
    paddingVertical: 17,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.lg,
  },
  ctaText: { color: COLORS.textOnPrimary, fontSize: 16, ...FONTS.headlineBold },
  ctaArrow: { color: COLORS.lime, fontSize: 20, ...FONTS.headlineBold },
});
