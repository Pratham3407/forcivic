import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import { MOCK_LEADERBOARD } from '../data/mockIssues';
import { api } from '../services/api';

export default function ProfileScreen({ user, userIssues = [] }) {
  const [leaderboard, setLeaderboard] = useState([]);

  // Fetch live leaderboard for the user's district
  useEffect(() => {
    let mounted = true;
    api.getLeaderboard(user.district || 'Ranchi').then((data) => {
      if (mounted && Array.isArray(data)) setLeaderboard(data);
    });
    return () => {
      mounted = false;
    };
  }, [user.district]);

  // Merge the user's current points into the board and rank everyone dynamically
  const rankedList = (() => {
    const base = leaderboard.length > 0 ? leaderboard : MOCK_LEADERBOARD;
    const map = new Map(base.map((e) => [e.name, { ...e, isUser: false }]));
    map.delete(`${user.name} (You)`);
    map.set(user.name, {
      ...(map.get(user.name) || {}),
      name: user.name,
      points: user.points || 0,
      verified: user.verifiedReports || 0,
      district: user.district || 'Ranchi',
      isUser: true,
    });
    return Array.from(map.values())
      .sort((a, b) => b.points - a.points)
      .map((e, idx) => ({ ...e, rank: idx + 1 }));
  })();

  const myRank = (rankedList.find((e) => e.isUser) || {}).rank || user.rank || 4;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* User Hero Card */}
      <View style={[styles.heroCard, SHADOWS.card]}>
        <View style={styles.avatarCircle}>
          <Icon name="person" size={32} color={COLORS.primary} />
        </View>
        <Text style={styles.userName}>{user.name}</Text>
        <Text style={styles.userRole}>
          {user.role === 'civilian' ? 'Verified Citizen' : 'District Admin'} • {user.district} ({user.pincode})
        </Text>

        {/* Civic Score Banner */}
        <LinearGradient
          colors={[COLORS.gradientStart, COLORS.gradientEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.scoreBanner}
        >
          <View style={styles.scoreBannerLeft}>
            <Text style={styles.scoreBannerLabel}>CIVIC POINTS</Text>
            <Text style={styles.scoreBannerVal}>{user.points} pts</Text>
          </View>
          <View style={styles.scoreBannerBadge}>
            <Icon name="verified" size={16} color={COLORS.onPrimaryContainer} />
            <Text style={styles.scoreBannerBadgeText}>Rank #{myRank} District Leaderboard</Text>
          </View>
        </LinearGradient>
      </View>

      {/* Metrics Row */}
      <View style={styles.metricsRow}>
        <View style={[styles.metricBox, SHADOWS.card]}>
          <Text style={styles.metricVal}>{user.verifiedReports || 8}</Text>
          <Text style={styles.metricLabel}>Verified Reports</Text>
        </View>
        <View style={[styles.metricBox, SHADOWS.card]}>
          <Text style={styles.metricVal}>{userIssues.length}</Text>
          <Text style={styles.metricLabel}>Total Submitted</Text>
        </View>
        <View style={[styles.metricBox, SHADOWS.card]}>
          <Text style={styles.metricVal}>100%</Text>
          <Text style={styles.metricLabel}>Accuracy Rate</Text>
        </View>
      </View>

      {/* Badges Section */}
      <Text style={styles.sectionHeading}>Earned Civic Badges</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.badgeScroll}>
        {(user.badges || [
          { title: 'Pothole Sentinel', icon: 'construction', date: 'Jul 2026' },
          { title: 'Civic Guardian', icon: 'verified_user', date: 'Aug 2026' },
          { title: 'Verified Spotter', icon: 'check_circle', date: 'Aug 2026' }
        ]).map((b, i) => (
          <View key={i} style={[styles.badgeCard, SHADOWS.card]}>
            <View style={styles.badgeIconCircle}>
              <Icon name={b.icon || 'verified'} size={24} color={COLORS.primary} />
            </View>
            <Text style={styles.badgeTitle}>{b.title}</Text>
            <Text style={styles.badgeDate}>{b.date}</Text>
          </View>
        ))}
      </ScrollView>

      {/* District Leaderboard */}
      <Text style={styles.sectionHeading}>District Leaderboard ({user.district || 'Ranchi'})</Text>
      <View style={[styles.leaderboardCard, SHADOWS.card]}>
        {rankedList.slice(0, 10).map((item) => (
          <View
            key={item.rank}
            style={[styles.leaderRow, item.isUser && styles.leaderRowUser]}
          >
            <Text style={[styles.leaderRank, item.rank <= 3 && { color: COLORS.primary, fontWeight: '700' }]}>
              #{item.rank}
            </Text>
            <View style={styles.leaderInfo}>
              <Text style={[styles.leaderName, item.isUser && { fontWeight: '700', color: COLORS.primary }]}>
                {item.name}
              </Text>
              <Text style={styles.leaderSub}>{item.verified} verified issues • {item.district}</Text>
            </View>
            <Text style={styles.leaderPoints}>{item.points} pts</Text>
          </View>
        ))}
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16 },

  heroCard: { backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 20, alignItems: 'center', marginBottom: 20 },
  avatarCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.primaryFixed, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  userName: { ...FONTS.headlineSm, color: COLORS.onSurface },
  userRole: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 2, marginBottom: 16 },

  scoreBanner: { width: '100%', borderRadius: RADIUS.xl, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreBannerLeft: { gap: 2 },
  scoreBannerLabel: { ...FONTS.labelSm, color: COLORS.onPrimary, opacity: 0.8, letterSpacing: 1 },
  scoreBannerVal: { ...FONTS.headlineSm, color: COLORS.onPrimary, fontWeight: '700' },
  scoreBannerBadge: { backgroundColor: COLORS.primaryContainer, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.full, flexDirection: 'row', alignItems: 'center', gap: 6 },
  scoreBannerBadgeText: { ...FONTS.labelSm, color: COLORS.onPrimaryContainer },

  metricsRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  metricBox: { flex: 1, backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 14, alignItems: 'center' },
  metricVal: { ...FONTS.headlineSm, color: COLORS.primary, fontWeight: '700' },
  metricLabel: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, marginTop: 4, textAlign: 'center' },

  sectionHeading: { ...FONTS.headlineSm, color: COLORS.onSurface, marginBottom: 12 },

  badgeScroll: { marginBottom: 24, flexDirection: 'row' },
  badgeCard: { width: 130, backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 14, alignItems: 'center', marginRight: 12 },
  badgeIconCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primaryFixed, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  badgeTitle: { ...FONTS.labelLg, color: COLORS.onSurface, textAlign: 'center', fontSize: 13 },
  badgeDate: { ...FONTS.labelSm, color: COLORS.outline, marginTop: 4 },

  leaderboardCard: { backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, overflow: 'hidden' },
  leaderRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: 1, borderBottomColor: COLORS.outlineVariant + '40', gap: 12 },
  leaderRowUser: { backgroundColor: COLORS.primaryFixed + '20' },
  leaderRank: { ...FONTS.labelLg, color: COLORS.onSurfaceVariant, width: 28 },
  leaderInfo: { flex: 1, gap: 2 },
  leaderName: { ...FONTS.labelLg, color: COLORS.onSurface },
  leaderSub: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, fontSize: 12 },
  leaderPoints: { ...FONTS.labelLg, color: COLORS.primary, fontWeight: '700' },
});
