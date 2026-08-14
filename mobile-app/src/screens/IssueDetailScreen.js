import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { STATUS_LIFECYCLE } from '../shared/constants';

export default function IssueDetailScreen({ issue, onBack, onUpvote }) {
  const [verified, setVerified] = useState(false);

  if (!issue) return null;

  const currentIdx = STATUS_LIFECYCLE.indexOf(issue.status);

  return (
    <View style={styles.root}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
            <Icon name="arrow_back" size={22} color={COLORS.onSurfaceVariant} />
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>Issues</Text>
        </View>
        <View style={styles.topBarRight}>
          <TouchableOpacity style={styles.iconBtn}>
            <Icon name="share" size={20} color={COLORS.onSurfaceVariant} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn}>
            <Icon name="notifications" size={20} color={COLORS.onSurfaceVariant} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header Info */}
        <View style={styles.headerSection}>
          <View style={styles.headerLeft}>
            <StatusBadge status={issue.status} />
            <Text style={styles.issueTitle}>{issue.title}</Text>
            <Text style={styles.issueId}>#{issue.ticketId || issue.id || issue._id}</Text>
          </View>
          <View style={styles.categoryIcon}>
            <Icon name="construction" size={24} color={COLORS.onPrimaryContainer} />
          </View>
        </View>

        {/* Assignment Info */}
        <View style={styles.assignGrid}>
          <View style={styles.assignItem}>
            <Text style={styles.assignLabel}>ASSIGNED TO</Text>
            <View style={styles.assignValue}>
              <Icon name="domain" size={16} color={COLORS.primary} />
              <Text style={styles.assignText}>{issue.department}</Text>
            </View>
          </View>
          <View style={styles.assignItem}>
            <Text style={styles.assignLabel}>EST. RESOLUTION</Text>
            <View style={styles.assignValue}>
              <Icon name="calendar_today" size={16} color={COLORS.primary} />
              <Text style={styles.assignText}>{issue.slaHoursRemaining}h remaining</Text>
            </View>
          </View>
        </View>

        {/* Status Timeline */}
        <View style={[styles.timelineCard, SHADOWS.card]}>
          <Text style={styles.timelineTitle}>Live Progress</Text>
          <View style={styles.timeline}>
            {[...STATUS_LIFECYCLE].reverse().map((status, idx) => {
              const reverseIdx = STATUS_LIFECYCLE.length - 1 - idx;
              const isDone = reverseIdx < currentIdx;
              const isCurrent = reverseIdx === currentIdx;
              const isFuture = reverseIdx > currentIdx;
              const timelineEntry = issue.timeline?.find((t) => t.status === status);

              return (
                <View key={status} style={[styles.timelineItem, isFuture && { opacity: 0.4 }]}>
                  {/* Connecting line */}
                  {idx < STATUS_LIFECYCLE.length - 1 && (
                    <View style={[styles.timelineLine, isDone && { backgroundColor: COLORS.secondary }, isCurrent && { backgroundColor: COLORS.surfaceVariant }]} />
                  )}
                  {/* Dot */}
                  <View style={[
                    styles.timelineDot,
                    isDone && { backgroundColor: COLORS.secondary },
                    isCurrent && { backgroundColor: COLORS.primary },
                    isFuture && { backgroundColor: COLORS.surfaceContainerHighest, borderWidth: 2, borderColor: COLORS.outlineVariant },
                  ]}>
                    {isDone && <Icon name="check" size={12} color={COLORS.onSecondary} />}
                    {isCurrent && <Icon name="sync" size={12} color={COLORS.onPrimary} />}
                  </View>
                  {/* Text */}
                  <View style={styles.timelineText}>
                    <Text style={[styles.timelineStatus, isCurrent && { color: COLORS.primary, fontWeight: '700' }]}>
                      {status}
                    </Text>
                    {timelineEntry && (
                      <>
                        <Text style={styles.timelineNote}>{timelineEntry.note}</Text>
                        <Text style={styles.timelineTime}>{timelineEntry.time}</Text>
                      </>
                    )}
                    {isFuture && !timelineEntry && (
                      <Text style={styles.timelineNote}>Pending</Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Field Updates */}
        {issue.photoUrl && (
          <View style={styles.fieldSection}>
            <View style={styles.fieldHeader}>
              <Text style={styles.fieldTitle}>Field Updates</Text>
              <Text style={styles.fieldCount}>1 Photo</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={[styles.fieldPhoto, SHADOWS.card]}>
                <Image source={{ uri: issue.photoUrl }} style={styles.fieldPhotoImg} />
              </View>
              {issue.resolutionPhotoUrl && (
                <View style={[styles.fieldPhoto, SHADOWS.card]}>
                  <Image source={{ uri: issue.resolutionPhotoUrl }} style={styles.fieldPhotoImg} />
                </View>
              )}
            </ScrollView>
          </View>
        )}

        {/* Officer Feedback */}
        {issue.assignedWorker && (
          <View style={styles.officerSection}>
            <Text style={styles.officerTitle}>Officer Feedback</Text>
            <View style={styles.officerMsg}>
              <View style={styles.officerAvatar}>
                <Icon name="person" size={18} color={COLORS.primary} />
              </View>
              <View style={styles.officerBubble}>
                <View style={styles.officerBubbleTop}>
                  <Text style={styles.officerName}>{issue.assignedWorker.name}</Text>
                </View>
                <Text style={styles.officerText}>
                  Work crew has been deployed. Updates will follow as progress is made on this issue.
                </Text>
              </View>
            </View>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Bottom Action */}
      <View style={styles.bottomAction}>
        <TouchableOpacity
          style={[styles.verifyBtn, verified && { backgroundColor: COLORS.secondary }]}
          onPress={() => {
            if (!verified) {
              const targetId = issue.ticketId || issue._id || issue.id;
              if (targetId) {
                onUpvote(targetId);
                setVerified(true);
              }
            }
          }}
          activeOpacity={0.85}
        >
          <Icon name={verified ? 'check_circle' : 'verified'} size={20} color={COLORS.onPrimary} />
          <Text style={styles.verifyBtnText}>
            {verified ? 'Resolution Verified' : 'Verify Resolution'}
          </Text>
        </TouchableOpacity>
        <Text style={styles.verifyHint}>
          Click only if the issue is fully resolved to your satisfaction.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },

  // Top Bar
  topBar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: COLORS.surfaceContainerLowest, borderBottomWidth: 1, borderBottomColor: COLORS.outlineVariant },
  topBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  topBarRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  topBarTitle: { ...FONTS.headlineMdMobile, color: COLORS.primary },

  content: { padding: 16 },

  // Header
  headerSection: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 },
  headerLeft: { flex: 1, gap: 8 },
  issueTitle: { ...FONTS.headlineMdMobile, color: COLORS.onSurface, marginTop: 4 },
  issueId: { ...FONTS.labelMd, color: COLORS.outline, letterSpacing: 1 },
  categoryIcon: { width: 48, height: 48, borderRadius: RADIUS.xl, backgroundColor: COLORS.primaryContainer, alignItems: 'center', justifyContent: 'center' },

  // Assignment Grid
  assignGrid: { flexDirection: 'row', gap: 16, paddingTop: 24, borderTopWidth: 1, borderTopColor: COLORS.outlineVariant, marginBottom: 24 },
  assignItem: { flex: 1, gap: 4 },
  assignLabel: { ...FONTS.labelSm, color: COLORS.outline, textTransform: 'uppercase', letterSpacing: 2 },
  assignValue: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  assignText: { ...FONTS.labelLg, color: COLORS.onSurface, fontWeight: '700' },

  // Timeline
  timelineCard: { backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: RADIUS.xl, padding: 24, marginBottom: 24 },
  timelineTitle: { ...FONTS.labelLg, color: COLORS.onSurface, marginBottom: 24 },
  timeline: { gap: 24 },
  timelineItem: { flexDirection: 'row', gap: 16 },
  timelineLine: { position: 'absolute', left: 11, top: 24, bottom: -24, width: 2, backgroundColor: COLORS.surfaceVariant },
  timelineDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  timelineText: { flex: 1 },
  timelineStatus: { ...FONTS.labelLg, color: COLORS.onSurface },
  timelineNote: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 2 },
  timelineTime: { ...FONTS.labelSm, color: COLORS.outline, marginTop: 2 },

  // Field Updates
  fieldSection: { marginBottom: 24 },
  fieldHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  fieldTitle: { ...FONTS.labelLg, color: COLORS.onSurface },
  fieldCount: { ...FONTS.labelSm, color: COLORS.primary, textTransform: 'uppercase', fontWeight: '700', letterSpacing: 2 },
  fieldPhoto: { width: 192, height: 108, borderRadius: RADIUS.xl, overflow: 'hidden', marginRight: 16, borderWidth: 1, borderColor: COLORS.outlineVariant },
  fieldPhotoImg: { width: '100%', height: '100%', resizeMode: 'cover' },

  // Officer
  officerSection: { gap: 16, marginBottom: 24 },
  officerTitle: { ...FONTS.labelLg, color: COLORS.onSurface },
  officerMsg: { flexDirection: 'row', gap: 12 },
  officerAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primaryContainer + '50', alignItems: 'center', justifyContent: 'center' },
  officerBubble: { flex: 1, backgroundColor: COLORS.surfaceContainer, padding: 16, borderRadius: 16, borderTopLeftRadius: 0, borderWidth: 1, borderColor: COLORS.outlineVariant },
  officerBubbleTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  officerName: { ...FONTS.labelMd, color: COLORS.onSurface, fontWeight: '700' },
  officerText: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant },

  // Bottom Action
  bottomAction: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: COLORS.surfaceContainerLowest, borderTopWidth: 1, borderTopColor: COLORS.outlineVariant, padding: 16 },
  verifyBtn: { height: 48, backgroundColor: COLORS.primary, borderRadius: RADIUS.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  verifyBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary },
  verifyHint: { ...FONTS.labelSm, color: COLORS.outline, textAlign: 'center', marginTop: 8 },
});
