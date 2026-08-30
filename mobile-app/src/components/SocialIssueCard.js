import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from './Icon';
import StatusBadge from './StatusBadge';
import PriorityChip from './PriorityChip';
import { getPriorityLevel } from '../utils/issueFilters';
import { PRIORITY_VISUALS } from '../theme/priority';
import { issueDistanceLabel } from '../utils/feedUtils';
import { formatDuration } from '../utils/mediaFormat';
import { useI18n } from '../i18n/LanguageContext';
import { categoryLabel } from '../i18n';

function localizedTimeAgo(iso, t) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60 * 1000) return t('feed.justNow');
  if (diff < 60 * 60 * 1000) return t('feed.minutesAgo', { n: Math.floor(diff / 60000) });
  if (diff < 24 * 60 * 60 * 1000) return t('feed.hoursAgo', { n: Math.floor(diff / 3600000) });
  return t('feed.daysAgo', { n: Math.floor(diff / 86400000) });
}

// Social-media style feed card for a civic issue. Memoized so FlatList
// re-renders only the cards whose data actually changed.
const SocialIssueCard = React.memo(function SocialIssueCard({
  issue,
  userPoint,
  onPress,
  onUpvote,
  onFlag,
}) {
  const { t } = useI18n();
  if (!issue) return null;

  const reporterName = issue.reportedBy?.name || issue.reportedByName || '';
  const timeLabel = localizedTimeAgo(issue.reportedAt, t);
  const distanceLabel = issueDistanceLabel(issue, userPoint);
  const priority = PRIORITY_VISUALS[getPriorityLevel(issue.priorityScore).key];
  const upvoted = !!issue.hasUpvoted;
  const commentCount = Number.isFinite(issue.commentCount) ? issue.commentCount : 0;
  const upvoteCount = issue.upvotes || 0;
  const category = categoryLabel(t, issue.categoryId || issue.category);
  const hasVideo = Array.isArray(issue.media) && issue.media.some((m) => m && m.type === 'video');
  const firstVideo = Array.isArray(issue.media) ? issue.media.find((m) => m && m.type === 'video') : null;
  const videoDuration = formatDuration(firstVideo?.duration);
  const [photoFailed, setPhotoFailed] = useState(false);

  return (
    <View style={[styles.card, SHADOWS.card]}>
      {/* Media */}
      <TouchableOpacity activeOpacity={0.9} onPress={onPress}>
        {issue.photoUrl && !photoFailed ? (
          <View>
            <Image
              source={{ uri: issue.photoUrl }}
              style={styles.photo}
              resizeMode="cover"
              onError={() => setPhotoFailed(true)}
            />
            {hasVideo && (
              <View style={styles.videoPlayBadge}>
                <Icon name="play_arrow" size={26} color={COLORS.onPrimary} />
              </View>
            )}
            {videoDuration ? (
              <View style={styles.durationBadge}>
                <Icon name="videocam" size={11} color={COLORS.onPrimary} />
                <Text style={styles.durationText}>{videoDuration}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={[styles.photo, styles.photoPlaceholder]}>
            <Icon name="construction" size={36} color={COLORS.outlineVariant} />
          </View>
        )}
      </TouchableOpacity>

      {/* Body */}
      <View style={styles.body}>
        <View style={styles.chipRow}>
          <StatusBadge status={issue.status} />
          <PriorityChip score={issue.priorityScore} />
          <View style={[styles.categoryPill, { borderColor: priority.border }]}>
            <Text style={[styles.categoryPillText, { color: priority.text }]} numberOfLines={1}>
              {category}
            </Text>
          </View>
        </View>

        <TouchableOpacity activeOpacity={0.8} onPress={onPress}>
          <Text style={styles.title} numberOfLines={2}>{issue.title}</Text>
          {issue.description ? (
            <Text style={styles.description} numberOfLines={2}>{issue.description}</Text>
          ) : null}
        </TouchableOpacity>

        {/* Reporter + time */}
        <View style={styles.reporterRow}>
          <View style={styles.reporterAvatar}>
            <Text style={styles.reporterInitial}>{(reporterName || 'C').charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.reporterName} numberOfLines={1}>
            {reporterName}
            {timeLabel ? <Text style={styles.reporterTime}> · {timeLabel}</Text> : null}
          </Text>
        </View>

        {/* Location */}
        {issue.locationName || distanceLabel ? (
          <View style={styles.locationRow}>
            <Icon name="near_me" size={13} color={COLORS.primary} />
            <Text style={styles.locationText} numberOfLines={1}>
              {issue.locationName || ''}
            </Text>
            {distanceLabel ? <Text style={styles.distanceText}>{distanceLabel}</Text> : null}
          </View>
        ) : null}
      </View>

      {/* Social action bar */}
      <View style={styles.actionBar}>
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={onUpvote}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="thumb_up" size={18} color={upvoted ? COLORS.primary : COLORS.onSurfaceVariant} />
          <Text style={[styles.actionText, upvoted && { color: COLORS.primary, fontWeight: '700' }]}>
            {upvoteCount} {upvoted ? t('feed.upvoted') : t('feed.upvote')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={onPress}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="chat_bubble" size={17} color={COLORS.onSurfaceVariant} />
          <Text style={styles.actionText}>{commentCount} {t('feed.comments')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={onFlag}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="flag" size={17} color={COLORS.onSurfaceVariant} />
          <Text style={styles.actionText}>{t('feed.flag')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.xl,
    marginBottom: 12,
    overflow: 'hidden',
  },
  photo: { width: '100%', height: 168, backgroundColor: COLORS.surfaceContainerHigh },
  photoPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  videoPlayBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.8)',
  },
  durationBadge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  durationText: { ...FONTS.labelSm, color: COLORS.onPrimary, fontWeight: '700' },
  body: { padding: 14 },
  chipRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  categoryPill: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: 160,
    backgroundColor: COLORS.surfaceContainerLowest,
  },
  categoryPillText: { ...FONTS.labelSm, fontWeight: '700' },
  title: { ...FONTS.headlineSm, color: COLORS.onSurface, marginBottom: 6 },
  description: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginBottom: 10 },
  reporterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  reporterAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.primaryFixed,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reporterInitial: { ...FONTS.labelSm, color: COLORS.primary, fontWeight: '700' },
  reporterName: { ...FONTS.labelMd, color: COLORS.onSurface, flex: 1 },
  reporterTime: { ...FONTS.labelMd, color: COLORS.outline },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  locationText: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, flex: 1 },
  distanceText: { ...FONTS.labelMd, color: COLORS.primary, fontWeight: '700' },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.outlineVariant,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: COLORS.surfaceContainerLow,
  },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 6 },
  actionText: { ...FONTS.labelMd, color: COLORS.onSurfaceVariant },
});

export default SocialIssueCard;
