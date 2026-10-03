import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image } from 'react-native';
import Icon from './Icon';
import StatusBadge from './StatusBadge';
import PriorityChip from './PriorityChip';
import Badge from './ui/Badge';
import { getCategoryVisual } from '../constants/categoryVisuals';
import { issueDistanceLabel, localizedTimeAgo } from '../utils/feedUtils';
import { resolveMediaUrl } from '../services/api';
import { formatDuration } from '../utils/mediaFormat';
import { useI18n } from '../i18n/LanguageContext';
import { categoryLabel } from '../i18n';
import { useThemeColors } from '../theme/ThemeProvider';

// Social-media style feed card for a civic issue. Memoized so FlatList
// re-renders only the cards whose data actually changed.
//
// Structure is unchanged -- media, chip row, title/description, reporter,
// location, action bar -- so FlatList measurement and the memo boundary behave
// exactly as before. What changed is that colour, radius and type now come from
// semantic tokens, so the card follows light/dark.
//
// Three bugs fixed along the way:
//
//   1. `useState` sat *after* the `if (!issue) return null` guard, so a card
//      whose issue went null between renders changed hook order. Hoisted.
//   2. The category pill was painted with *priority* visuals, so the same
//      category showed a different colour depending on urgency and the colour
//      meant nothing. It now uses the category's own tone from categoryVisuals.
//   3. The photo touchable had no label at all, so it was an unlabelled stop in
//      the screen-reader order. It now announces the issue it opens.
const SocialIssueCard = React.memo(function SocialIssueCard({
  issue,
  userPoint,
  onPress,
  onUpvote,
  onFlag,
}) {
  const { t } = useI18n();
  const colors = useThemeColors();
  const [photoFailed, setPhotoFailed] = useState(false);
  if (!issue) return null;

  const reporterName = issue.reportedBy?.name || issue.reportedByName || '';
  const timeLabel = localizedTimeAgo(issue.reportedAt, t);
  const distanceLabel = issueDistanceLabel(issue, userPoint);
  const upvoted = !!issue.hasUpvoted;
  const commentCount = Number.isFinite(issue.commentCount) ? issue.commentCount : 0;
  const upvoteCount = issue.upvotes || 0;
  const categoryId = issue.categoryId || issue.category;
  const category = categoryLabel(t, categoryId);
  const categoryVisual = getCategoryVisual(categoryId);
  const hasVideo = Array.isArray(issue.media) && issue.media.some((m) => m && m.type === 'video');
  const firstVideo = Array.isArray(issue.media) ? issue.media.find((m) => m && m.type === 'video') : null;
  const videoDuration = formatDuration(firstVideo?.duration);

  const openLabel = t('feed.openIssue', { title: issue.title || category });

  return (
    <View className="mb-3 overflow-hidden rounded-box border border-base-300 bg-base-100">
      {/* Media */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={openLabel}
      >
        {issue.photoUrl && !photoFailed ? (
          <View>
            <Image
              source={{ uri: resolveMediaUrl(issue.photoUrl) }}
              className="h-44 w-full bg-base-200"
              resizeMode="cover"
              onError={() => setPhotoFailed(true)}
            />
            {hasVideo ? (
              <View className="absolute left-1/2 top-1/2 -ml-[22px] -mt-[22px] h-11 w-11 items-center justify-center rounded-full border-2 border-white/80 bg-black/55">
                <Icon name="play_arrow" size={26} color={colors['primary-content']} />
              </View>
            ) : null}
            {videoDuration ? (
              <View className="absolute bottom-2 left-2 flex-row items-center gap-1 rounded-badge bg-black/65 px-1.5 py-0.5">
                <Icon name="videocam" size={11} color={colors['primary-content']} />
                <Text className="text-eyebrow text-primary-content">{videoDuration}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View className="h-44 w-full items-center justify-center bg-base-200">
            <Icon name="construction" size={36} color={colors.muted} />
          </View>
        )}
      </TouchableOpacity>

      {/* Body */}
      <View className="p-3.5">
        <View className="mb-2.5 flex-row flex-wrap items-center gap-1.5">
          <StatusBadge status={issue.status} />
          <PriorityChip score={issue.priorityScore} />
          <Badge
            label={category}
            tone={categoryVisual.tone}
            icon={categoryVisual.icon}
            uppercase={false}
          />
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={openLabel}
        >
          <Text className="mb-1.5 text-title text-base-content" numberOfLines={2}>
            {issue.title}
          </Text>
          {issue.description ? (
            <Text className="mb-2.5 text-body text-muted" numberOfLines={2}>
              {issue.description}
            </Text>
          ) : null}
        </TouchableOpacity>

        {/* Reporter + time */}
        <View className="mb-1.5 flex-row items-center gap-2">
          <View className="h-6 w-6 items-center justify-center rounded-full bg-primary-container">
            <Text className="text-eyebrow text-primary-container-content">
              {(reporterName || 'C').charAt(0).toUpperCase()}
            </Text>
          </View>
          <Text className="flex-1 text-label text-base-content" numberOfLines={1}>
            {reporterName}
            {timeLabel ? <Text className="text-muted"> · {timeLabel}</Text> : null}
          </Text>
        </View>

        {/* Location */}
        {issue.locationName || distanceLabel ? (
          <View className="flex-row items-center gap-1.5">
            <Icon name="near_me" size={13} color={colors.primary} />
            <Text className="flex-1 text-body-sm text-muted" numberOfLines={1}>
              {issue.locationName || ''}
            </Text>
            {distanceLabel ? (
              <Text className="text-label text-primary">{distanceLabel}</Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Social action bar */}
      <View className="flex-row items-center gap-1 border-t border-base-300 bg-base-200 px-2 py-1">
        <TouchableOpacity
          className="min-h-tap flex-1 flex-row items-center justify-center gap-1.5 rounded-field px-1 active:opacity-70"
          onPress={onUpvote}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ selected: upvoted }}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="thumb_up" size={18} color={upvoted ? colors.primary : colors.muted} />
          <Text className={upvoteLabel(upvoted)}>
            {upvoteCount} {upvoted ? t('feed.upvoted') : t('feed.upvote')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          className="min-h-tap flex-1 flex-row items-center justify-center gap-1.5 rounded-field px-1 active:opacity-70"
          onPress={onPress}
          activeOpacity={0.7}
          accessibilityRole="button"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="chat_bubble" size={17} color={colors.muted} />
          <Text className="text-label text-muted">
            {commentCount} {t('feed.comments')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          className="min-h-tap flex-1 flex-row items-center justify-center gap-1.5 rounded-field px-1 active:opacity-70"
          onPress={onFlag}
          activeOpacity={0.7}
          accessibilityRole="button"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="flag" size={17} color={colors.muted} />
          <Text className="text-label text-muted">{t('feed.flag')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
});

/**
 * Active/upvoted tint. Not interpolated, because Tailwind's scanner only sees
 * literal candidates. The weight already comes from `text-label`; adding a
 * second font-weight utility here would be order-dependent and ambiguous, so the
 * selected state is carried by colour plus accessibilityState instead.
 */
function upvoteLabel(upvoted) {
  return upvoted ? 'text-label text-primary' : 'text-label text-muted';
}

export default SocialIssueCard;