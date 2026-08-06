import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import { MOCK_LEADERBOARD } from '../data/mockIssues';
import Icon from '../components/Icon';

export default function ProfileScreen({ user, userIssues }) {
  const totalReports = userIssues?.length || 0;
  const resolvedReports = userIssues?.filter(i => i.status === 'Resolved' || i.status === 'Verified/Closed').length || 0;

  const progressPercent = user.points > 0 ? Math.min((user.points / 500) * 100, 100) : 0;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile Hero */}
      <LinearGradient
        colors={[COLORS.primary, COLORS.primaryContainer, COLORS.primaryLight]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroSection}
      >
        <View style={styles.avatarContainer}>
          <View style={styles.avatar}>
            <Text style={{ fontSize: 30 }}>👤</Text>
          </View>
          <View style={styles.rankBadge}>
            <Text style={styles.rankText}>#{user.rank}</Text>
          </View>
        </View>

        <Text style={styles.userName}>{user.name}</Text>
        <View style={styles.roleRow}>
          <View style={styles.rolePill}>
            <View style={[styles.roleDot, { backgroundColor: user.role === 'civilian' ? COLORS.lime : COLORS.info }]} />
            <Text style={styles.roleLabel}>
              {user.role === 'civilian' ? 'Citizen Reporter' : 'Admin'}
            </Text>
          </View>
          <Text style={styles.metaText}>📍 {user.district}, {user.state}</Text>
        </View>

        {/* Points Progress */}
        <View style={styles.pointsCard}>
          <View style={styles.pointsHeader}>
            <Text style={styles.pointsTitle}>🏆 Civic Points</Text>
            <Text style={styles.pointsValue}>{user.points}</Text>
          </View>
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
          </View>
          <Text style={styles.progressLabel}>
            {500 - user.points > 0 ? `${500 - user.points} more to reach Gold Tier` : '🎉 Gold Tier Achieved!'}
          </Text>
        </View>
      </LinearGradient>

      {/* Stats Grid */}
      <View style={styles.statsGrid}>
        {[
          { icon: '📋', val: totalReports, label: 'Reports Filed', color: COLORS.info },
          { icon: '✅', val: user.verifiedReports, label: 'Verified', color: COLORS.success },
          { icon: '🏆', val: `#${user.rank}`, label: 'District Rank', color: COLORS.warning },
          { icon: '⭐', val: resolvedReports, label: 'Resolved', color: '#8B5CF6' },
        ].map((stat, idx) => (
          <View key={idx} style={styles.statCard}>
            <Text style={{ fontSize: 20 }}>{stat.icon}</Text>
            <Text style={[styles.statVal, { color: stat.color }]}>{stat.val}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </View>
        ))}
      </View>

      {/* Badges */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🎖️ Badges Earned</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgeRow}>
          {user.badges?.map((badge, idx) => (
            <View key={idx} style={styles.badgeCard}>
              <View style={styles.badgeIcon}>
                <Text style={{ fontSize: 22 }}>
                  {badge.title.includes('Pothole') ? '🛡️' :
                   badge.title.includes('Guardian') ? '🏅' : '✅'}
                </Text>
              </View>
              <Text style={styles.badgeTitle}>{badge.title}</Text>
              <Text style={styles.badgeDate}>{badge.date}</Text>
            </View>
          ))}
        </ScrollView>
      </View>

      {/* Leaderboard */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🏅 District Leaderboard</Text>
        <View style={styles.leaderboardCard}>
          {MOCK_LEADERBOARD.map((entry) => (
            <View
              key={entry.rank}
              style={[styles.leaderRow, entry.isUser && styles.leaderRowUser]}
            >
              <View style={[styles.leaderRank, entry.rank <= 3 && styles.leaderRankTop]}>
                <Text style={[styles.leaderRankText, entry.rank <= 3 && { color: '#FFF' }]}>
                  {entry.rank <= 3 ? ['🥇','🥈','🥉'][entry.rank-1] : `#${entry.rank}`}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.leaderName, entry.isUser && { color: COLORS.primary }]}>
                  {entry.name}
                </Text>
                <Text style={styles.leaderDistrict}>{entry.district} · {entry.verified} verified</Text>
              </View>
              <Text style={styles.leaderPoints}>{entry.points}</Text>
              <Text style={styles.leaderPtsLabel}>pts</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>⚙️ Quick Actions</Text>
        {[
          { icon: '📍', label: 'Change Default Pincode', desc: `Currently: ${user.pincode}` },
          { icon: '🔔', label: 'Notification Settings', desc: 'Manage alerts' },
          { icon: 'ℹ️', label: 'About ForLok', desc: 'v1.0.0 · SIH25031' },
        ].map((action, idx) => (
          <TouchableOpacity key={idx} style={styles.actionRow} activeOpacity={0.8}>
            <Text style={{ fontSize: 18 }}>{action.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionLabel}>{action.label}</Text>
              <Text style={styles.actionDesc}>{action.desc}</Text>
            </View>
            <Icon name="chevronRight" size={16} color={COLORS.textLow} />
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingBottom: 40 },
  heroSection: {
    padding: 20,
    paddingTop: 24,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
    alignItems: 'center',
  },
  avatarContainer: { position: 'relative', marginBottom: 12 },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: COLORS.lime,
  },
  rankBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: COLORS.lime,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  rankText: { fontSize: 11, color: COLORS.primary, ...FONTS.headlineBold },
  userName: { color: '#FFF', fontSize: 20, ...FONTS.headlineBold },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  roleDot: { width: 6, height: 6, borderRadius: 3 },
  roleLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 11, ...FONTS.bodyMedium },
  metaText: { color: 'rgba(255,255,255,0.5)', fontSize: 11 },
  pointsCard: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: RADIUS.lg,
    padding: 14,
    marginTop: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  pointsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  pointsTitle: { color: 'rgba(255,255,255,0.7)', fontSize: 12, ...FONTS.captionBold },
  pointsValue: { color: COLORS.lime, fontSize: 22, ...FONTS.headlineBold },
  progressBarBg: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.lime,
    borderRadius: 3,
  },
  progressLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 10, marginTop: 6, textAlign: 'center' },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    marginTop: -8,
    gap: 10,
  },
  statCard: {
    width: '47%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.slateBorder,
    ...SHADOWS.card,
  },
  statVal: { fontSize: 22, ...FONTS.headlineBold, marginTop: 4 },
  statLabel: { fontSize: 11, color: COLORS.textLow, marginTop: 2, ...FONTS.captionBold },
  section: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: { fontSize: 15, color: COLORS.textHigh, ...FONTS.titleBold, marginBottom: 12 },
  badgeRow: { gap: 12 },
  badgeCard: {
    width: 100,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.slateBorder,
    ...SHADOWS.card,
  },
  badgeIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceDim,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  badgeTitle: { fontSize: 11, color: COLORS.textHigh, textAlign: 'center', ...FONTS.titleBold },
  badgeDate: { fontSize: 9, color: COLORS.textLow, marginTop: 2 },
  leaderboardCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.slateBorder,
  },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceDim,
  },
  leaderRowUser: { backgroundColor: COLORS.primary + '08' },
  leaderRank: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceDim,
    justifyContent: 'center',
    alignItems: 'center',
  },
  leaderRankTop: { backgroundColor: COLORS.primary },
  leaderRankText: { fontSize: 12, color: COLORS.textMid, ...FONTS.headlineBold },
  leaderName: { fontSize: 13, color: COLORS.textHigh, ...FONTS.titleBold },
  leaderDistrict: { fontSize: 10, color: COLORS.textLow, marginTop: 1 },
  leaderPoints: { fontSize: 16, color: COLORS.primary, ...FONTS.headlineBold },
  leaderPtsLabel: { fontSize: 10, color: COLORS.textLow, ...FONTS.captionBold },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: RADIUS.md,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.slateBorder,
  },
  actionLabel: { fontSize: 13, color: COLORS.textHigh, ...FONTS.titleBold },
  actionDesc: { fontSize: 11, color: COLORS.textLow, marginTop: 1 },
});
