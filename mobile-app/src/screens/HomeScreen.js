import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, StyleSheet, TextInput } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import PriorityChip from '../components/PriorityChip';

export default function HomeScreen({ issues = [], pincode, onPincodeChange, onSelectIssue, onUpvoteIssue, onReport }) {
  const [search, setSearch] = useState('');

  const filteredIssues = issues.filter((i) => {
    if (search) {
      const q = search.toLowerCase();
      return (
        (i.title || '').toLowerCase().includes(q) ||
        (i.category || '').toLowerCase().includes(q) ||
        (i.pincode || '').includes(q) ||
        (i.locationName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Welcome Section */}
      <View style={styles.welcomeRow}>
        <View style={styles.welcomeText}>
          <Text style={styles.welcomeTitle}>Good Morning, Citizen</Text>
          <View style={styles.locationRow}>
            <Icon name="near_me" size={14} color={COLORS.onSurfaceVariant} />
            <Text style={styles.locationText}>
              {pincode ? `${pincode} • Ward Area` : 'Detecting your location…'}
            </Text>
          </View>
        </View>
        <View style={styles.avatar}>
          <Icon name="person" size={22} color={COLORS.primary} />
        </View>
      </View>

      {/* Search Bar */}
      <View style={[styles.searchBar, SHADOWS.card]}>
        <Icon name="search" size={20} color={COLORS.outline} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search issues, category, pincode..."
          placeholderTextColor={COLORS.outline}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Icon name="close" size={18} color={COLORS.outline} />
          </TouchableOpacity>
        )}
      </View>

      {/* Civic Score Widget */}
      <LinearGradient
        colors={[COLORS.gradientStart, COLORS.gradientEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.scoreCard}
      >
        <View style={styles.scoreContent}>
          <View>
            <Text style={styles.scoreLabel}>CIVIC SCORE</Text>
            <Text style={styles.scoreValue}>
              1,240 <Text style={styles.scorePts}>pts</Text>
            </Text>
            <View style={styles.scoreBadge}>
              <Icon name="verified" size={12} color={COLORS.onPrimaryContainer} />
              <Text style={styles.scoreBadgeText}>Elite Citizen</Text>
            </View>
          </View>
          <View style={styles.scoreRight}>
            <View style={styles.badgeRow}>
              <View style={[styles.badgeCircle, { backgroundColor: COLORS.gradientEnd }]}>
                <Icon name="add_road" size={16} color={COLORS.onPrimary} />
              </View>
              <View style={[styles.badgeCircle, { backgroundColor: COLORS.secondary, marginLeft: -8 }]}>
                <Icon name="eco" size={16} color={COLORS.onPrimary} />
              </View>
              <View style={[styles.badgeCircle, { backgroundColor: COLORS.tertiary, marginLeft: -8 }]}>
                <Icon name="group" size={16} color={COLORS.onPrimary} />
              </View>
            </View>
            <Text style={styles.scoreTopText}>Top 5% this month</Text>
          </View>
        </View>
        <View style={styles.scoreDecor} />
      </LinearGradient>

      {/* Report Button */}
      <TouchableOpacity style={styles.reportBtn} activeOpacity={0.85} onPress={onReport}>
        <Icon name="add_circle" size={26} color={COLORS.onPrimary} />
        <Text style={styles.reportBtnText}>Report an Issue</Text>
      </TouchableOpacity>

      {/* Nearby Issues Mini-Map */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Issues Nearby</Text>
        <Text style={styles.sectionLink}>View full map</Text>
      </View>
      <View style={[styles.mapPreview, SHADOWS.card]}>
        <View style={styles.mapPlaceholder}>
          <Icon name="map" size={40} color={COLORS.outlineVariant} />
          <Text style={styles.mapPlaceholderText}>Interactive Map</Text>
        </View>
        <View style={styles.mapBadge}>
          <View style={styles.mapBadgeDot} />
          <Text style={styles.mapBadgeText}>{filteredIssues.length} Active issues</Text>
        </View>
      </View>

      {/* My Recent Reports */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>My Recent Reports</Text>
        <Text style={styles.sectionLink}>View all</Text>
      </View>

      {filteredIssues.slice(0, 3).map((issue, index) => (
        <TouchableOpacity
          key={issue._id || issue.id || index}
          style={[styles.reportCard, SHADOWS.card]}
          onPress={() => onSelectIssue(issue)}
          activeOpacity={0.85}
        >
          <View style={styles.reportCardThumb}>
            {issue.photoUrl ? (
              <Image source={{ uri: issue.photoUrl }} style={styles.reportCardImg} />
            ) : (
              <Icon name="construction" size={20} color={COLORS.onSurfaceVariant} />
            )}
          </View>
          <View style={styles.reportCardBody}>
            <View style={styles.reportCardTop}>
              <Text style={styles.reportCardTitle} numberOfLines={1}>{issue.title}</Text>
              <StatusBadge status={issue.status} />
            </View>
            <Text style={styles.reportCardLocation} numberOfLines={1}>{issue.locationName}</Text>
            <View style={styles.reportCardMeta}>
              <Icon name="calendar_today" size={11} color={COLORS.outline} />
              <Text style={styles.reportCardMetaText}>{issue.reportedAt}</Text>
            </View>
          </View>
        </TouchableOpacity>
      ))}

      {/* Ward Announcements */}
      <Text style={[styles.sectionTitle, { marginTop: 24, marginBottom: 8 }]}>Ward Announcements</Text>
      <View style={[styles.announcementCard]}>
        <View style={styles.announcementIcon}>
          <Icon name="campaign" size={20} color={COLORS.primary} />
        </View>
        <View style={styles.announcementBody}>
          <Text style={styles.announcementTitle}>Scheduled Water Cut</Text>
          <Text style={styles.announcementDesc}>
            Maintenance on Sunday, 10th Oct from 8 AM to 4 PM for your ward area.
          </Text>
          <Text style={styles.announcementLink}>Read more</Text>
        </View>
      </View>

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingTop: 8 },

  // Welcome
  welcomeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 },
  welcomeText: { flex: 1 },
  welcomeTitle: { ...FONTS.headlineLgMobile, color: COLORS.onSurface },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  locationText: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant },
  avatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: COLORS.primaryFixed, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surfaceContainerHigh },

  // Search
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: RADIUS.xl, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 24 },
  searchInput: { flex: 1, ...FONTS.bodyMd, color: COLORS.onSurface, paddingVertical: 0 },

  // Civic Score
  scoreCard: { borderRadius: RADIUS.xl, padding: 16, marginBottom: 24, overflow: 'hidden' },
  scoreContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 1 },
  scoreLabel: { ...FONTS.labelMd, color: COLORS.onPrimary, opacity: 0.9, textTransform: 'uppercase', letterSpacing: 2 },
  scoreValue: { ...FONTS.headlineLg, color: COLORS.onPrimary, marginTop: 4 },
  scorePts: { ...FONTS.labelLg, color: COLORS.onPrimary, opacity: 0.8 },
  scoreBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.primaryContainer, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full, marginTop: 8, alignSelf: 'flex-start' },
  scoreBadgeText: { ...FONTS.labelSm, color: COLORS.onPrimaryContainer },
  scoreRight: { alignItems: 'flex-end' },
  badgeRow: { flexDirection: 'row' },
  badgeCircle: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  scoreTopText: { ...FONTS.labelSm, color: COLORS.onPrimary, opacity: 0.8, marginTop: 8 },
  scoreDecor: { position: 'absolute', right: -16, bottom: -16, width: 96, height: 96, borderRadius: 48, backgroundColor: 'rgba(255,255,255,0.1)' },

  // Report Button
  reportBtn: { height: 64, backgroundColor: COLORS.primary, borderRadius: RADIUS.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 24 },
  reportBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary, fontWeight: '700' },

  // Section
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sectionTitle: { ...FONTS.headlineSm, color: COLORS.onSurface },
  sectionLink: { ...FONTS.labelMd, color: COLORS.primary },

  // Mini-Map
  mapPreview: { height: 180, borderRadius: RADIUS.xl, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.outlineVariant, marginBottom: 24, backgroundColor: COLORS.surfaceContainerLow },
  mapPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  mapPlaceholderText: { ...FONTS.bodyMd, color: COLORS.outline },
  mapBadge: { position: 'absolute', bottom: 12, left: 12, backgroundColor: COLORS.surfaceContainerLowest, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.lg, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: COLORS.outlineVariant },
  mapBadgeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.error },
  mapBadgeText: { ...FONTS.labelSm, fontWeight: '700', color: COLORS.onSurface },

  // Report Card
  reportCard: { backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: RADIUS.xl, padding: 16, flexDirection: 'row', gap: 12, marginBottom: 8 },
  reportCardThumb: { width: 64, height: 64, borderRadius: RADIUS.lg, backgroundColor: COLORS.surfaceContainerHigh, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  reportCardImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  reportCardBody: { flex: 1 },
  reportCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  reportCardTitle: { ...FONTS.labelLg, color: COLORS.onSurface, flex: 1 },
  reportCardLocation: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 4 },
  reportCardMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  reportCardMetaText: { ...FONTS.labelSm, color: COLORS.outline, textTransform: 'uppercase' },

  // Announcement
  announcementCard: { backgroundColor: COLORS.surfaceContainerLow, borderRadius: RADIUS.xl, padding: 16, flexDirection: 'row', gap: 12, borderWidth: 1, borderColor: COLORS.outlineVariant + '50' },
  announcementIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primaryFixed, alignItems: 'center', justifyContent: 'center' },
  announcementBody: { flex: 1 },
  announcementTitle: { ...FONTS.labelLg, color: COLORS.onSurface },
  announcementDesc: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 4 },
  announcementLink: { ...FONTS.labelMd, color: COLORS.primary, marginTop: 6 },
});
