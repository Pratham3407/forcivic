import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import { STATUS_LIFECYCLE, STATUS_COLORS } from '../shared/constants';
import PriorityChip from '../components/PriorityChip';
import StatusBadge from '../components/StatusBadge';
import Icon from '../components/Icon';

export default function IssueDetailScreen({ issue, onBack, onUpvote }) {
  const currentStepIdx = STATUS_LIFECYCLE.indexOf(issue.status);

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.7}>
          <Icon name="back" size={18} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.ticketId}>{issue.id}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Hero Image */}
        {issue.photoUrl && (
          <Image source={{ uri: issue.photoUrl }} style={styles.heroImage} resizeMode="cover" />
        )}

        {/* Issue Header Card */}
        <View style={styles.headerCard}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.catTag}>
                <Text style={styles.catText}>{issue.category}</Text>
              </View>
              <Text style={styles.issueTitle}>{issue.title}</Text>
            </View>
            <PriorityChip score={issue.priorityScore} isSafetyHazard={issue.isSafetyHazard} />
          </View>

          <View style={styles.locationRow}>
            <Icon name="pin" size={12} />
            <Text style={styles.locationText}>{issue.locationName}</Text>
          </View>

          <Text style={styles.description}>{issue.description}</Text>

          {/* Stats Row */}
          <View style={styles.statsRow}>
            <View style={styles.statPill}>
              <Icon name="clock" size={12} />
              <Text style={styles.statText}>SLA: {issue.slaHoursRemaining}h left</Text>
            </View>
            <View style={styles.statPill}>
              <Icon name="upvote" size={12} />
              <Text style={styles.statText}>{issue.upvotes} upvotes</Text>
            </View>
            <TouchableOpacity
              style={styles.upvoteAction}
              onPress={() => onUpvote(issue.id)}
              activeOpacity={0.7}
            >
              <Text style={styles.upvoteActionText}>▲ Upvote</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Timeline Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📋 Resolution Timeline</Text>

          <View style={styles.timelineContainer}>
            {STATUS_LIFECYCLE.map((statusStep, idx) => {
              const timelineEntry = issue.timeline?.find(t => t.status === statusStep);
              const isCompleted = idx <= currentStepIdx;
              const isCurrent = idx === currentStepIdx;
              const isLast = idx === STATUS_LIFECYCLE.length - 1;

              return (
                <View key={statusStep} style={styles.timelineItem}>
                  {/* Vertical Line */}
                  {!isLast && (
                    <View style={[styles.timelineLine, isCompleted && styles.timelineLineActive]} />
                  )}

                  {/* Dot */}
                  <View style={[
                    styles.timelineDot,
                    isCompleted && styles.timelineDotActive,
                    isCurrent && styles.timelineDotCurrent,
                  ]}>
                    {isCompleted && <Text style={styles.dotCheck}>✓</Text>}
                  </View>

                  {/* Content */}
                  <View style={[styles.timelineContent, isCurrent && styles.timelineContentCurrent]}>
                    <Text style={[styles.timelineStatus, isCompleted && styles.timelineStatusActive]}>
                      {statusStep}
                    </Text>
                    {timelineEntry && (
                      <>
                        <Text style={styles.timelineTime}>{timelineEntry.time}</Text>
                        <Text style={styles.timelineNote}>{timelineEntry.note}</Text>
                      </>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Assigned Officers */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>👷 Assigned Personnel</Text>

          {issue.assignedWorker && (
            <View style={styles.personCard}>
              <View style={styles.personAvatar}>
                <Text style={{ fontSize: 20 }}>👷</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.personName}>{issue.assignedWorker.name}</Text>
                <Text style={styles.personRole}>Field Worker</Text>
              </View>
              <TouchableOpacity style={styles.callBtn} activeOpacity={0.8}>
                <Icon name="phone" size={14} />
              </TouchableOpacity>
            </View>
          )}

          {issue.officerInCharge && (
            <View style={styles.personCard}>
              <View style={styles.personAvatar}>
                <Text style={{ fontSize: 20 }}>🏛️</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.personName}>{issue.officerInCharge.name}</Text>
                <Text style={styles.personRole}>Officer In Charge</Text>
              </View>
              <TouchableOpacity style={styles.callBtn} activeOpacity={0.8}>
                <Icon name="phone" size={14} />
              </TouchableOpacity>
            </View>
          )}

          {!issue.assignedWorker && !issue.officerInCharge && (
            <View style={styles.noPerson}>
              <Text style={styles.noPersonText}>Not yet assigned. Awaiting admin action.</Text>
            </View>
          )}
        </View>

        {/* Resolution Proof */}
        {issue.resolutionPhotoUrl && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>✅ Resolution Proof</Text>
            <Image source={{ uri: issue.resolutionPhotoUrl }} style={styles.proofImage} resizeMode="cover" />
          </View>
        )}

        {/* Reporter Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📢 Reporter</Text>
          <View style={styles.reporterCard}>
            <View style={styles.reporterAvatar}>
              <Text style={{ fontSize: 18 }}>👤</Text>
            </View>
            <View>
              <Text style={styles.reporterName}>{issue.reportedBy?.name}</Text>
              <Text style={styles.reporterMeta}>
                {issue.reportedBy?.points} points · Pincode {issue.reportedBy?.pincode}
              </Text>
            </View>
          </View>
          <Text style={styles.reportedAt}>Reported on: {issue.reportedAt}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    paddingHorizontal: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slateBorder,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 14, color: COLORS.textHigh, ...FONTS.titleBold },
  ticketId: { fontSize: 11, fontFamily: 'monospace', color: COLORS.textLow, ...FONTS.captionBold },
  scrollContent: { paddingBottom: 40 },
  heroImage: {
    width: '100%',
    height: 200,
  },
  headerCard: {
    backgroundColor: COLORS.surface,
    padding: 16,
    marginHorizontal: 16,
    marginTop: -12,
    borderRadius: RADIUS.lg,
    ...SHADOWS.elevated,
  },
  headerRow: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  catTag: {
    backgroundColor: COLORS.primary + '0D',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  catText: { fontSize: 11, color: COLORS.primary, ...FONTS.titleBold },
  issueTitle: { fontSize: 17, color: COLORS.textHigh, ...FONTS.headlineBold, lineHeight: 22 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 10 },
  locationText: { fontSize: 12, color: COLORS.textMid, ...FONTS.bodyMedium },
  description: { fontSize: 13, color: COLORS.textMid, lineHeight: 20, marginBottom: 14 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceDim,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceDim,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  statText: { fontSize: 11, color: COLORS.textMid, ...FONTS.bodyMedium },
  upvoteAction: {
    marginLeft: 'auto',
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
  },
  upvoteActionText: { color: COLORS.success, fontSize: 12, ...FONTS.headlineBold },
  section: {
    marginTop: 20,
    marginHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 15,
    color: COLORS.textHigh,
    ...FONTS.titleBold,
    marginBottom: 14,
  },
  timelineContainer: { paddingLeft: 4 },
  timelineItem: {
    flexDirection: 'row',
    position: 'relative',
    marginBottom: 4,
  },
  timelineLine: {
    position: 'absolute',
    left: 8,
    top: 20,
    bottom: -4,
    width: 2,
    backgroundColor: COLORS.surfaceDim,
  },
  timelineLineActive: { backgroundColor: COLORS.lime },
  timelineDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.surfaceDim,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    marginTop: 2,
    zIndex: 2,
  },
  timelineDotActive: { backgroundColor: COLORS.primaryLight },
  timelineDotCurrent: {
    backgroundColor: COLORS.lime,
    borderWidth: 3,
    borderColor: COLORS.primary,
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  dotCheck: { color: '#FFF', fontSize: 9, ...FONTS.headlineBold },
  timelineContent: {
    flex: 1,
    paddingBottom: 16,
    minHeight: 40,
  },
  timelineContentCurrent: {
    backgroundColor: COLORS.primary + '08',
    padding: 10,
    borderRadius: RADIUS.md,
    marginBottom: 4,
  },
  timelineStatus: { fontSize: 13, color: COLORS.textLow, ...FONTS.titleBold },
  timelineStatusActive: { color: COLORS.textHigh },
  timelineTime: { fontSize: 11, color: COLORS.textLow, marginTop: 2 },
  timelineNote: { fontSize: 12, color: COLORS.textMid, marginTop: 4, lineHeight: 17 },
  personCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: RADIUS.md,
    gap: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.slateBorder,
  },
  personAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.surfaceDim,
    justifyContent: 'center',
    alignItems: 'center',
  },
  personName: { fontSize: 13, color: COLORS.textHigh, ...FONTS.titleBold },
  personRole: { fontSize: 11, color: COLORS.textLow, marginTop: 1 },
  callBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.successBg,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.successBorder,
  },
  noPerson: {
    backgroundColor: COLORS.warningBg,
    padding: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
  },
  noPersonText: { fontSize: 12, color: COLORS.warning, ...FONTS.bodyMedium },
  proofImage: {
    width: '100%',
    height: 180,
    borderRadius: RADIUS.md,
  },
  reporterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  reporterAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surfaceDim,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reporterName: { fontSize: 13, color: COLORS.textHigh, ...FONTS.titleBold },
  reporterMeta: { fontSize: 11, color: COLORS.textLow, marginTop: 1 },
  reportedAt: { fontSize: 11, color: COLORS.textLow, ...FONTS.bodyMedium },
});
