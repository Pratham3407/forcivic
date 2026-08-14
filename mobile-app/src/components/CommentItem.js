import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme/colors';
import { useI18n } from '../i18n/LanguageContext';

function localizedTimeAgo(iso, t) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60 * 1000) return t('feed.justNow');
  if (diff < 60 * 60 * 1000) return t('feed.minutesAgo', { n: Math.floor(diff / 60000) });
  if (diff < 24 * 60 * 60 * 1000) return t('feed.hoursAgo', { n: Math.floor(diff / 3600000) });
  return t('feed.daysAgo', { n: Math.floor(diff / 86400000) });
}

export default function CommentItem({ comment }) {
  const { t } = useI18n();
  if (!comment) return null;
  const author = comment.authorName || comment.name || 'Citizen';
  const time = localizedTimeAgo(comment.createdAt, t);

  return (
    <View style={styles.row}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{author.charAt(0).toUpperCase()}</Text>
      </View>
      <View style={styles.bubble}>
        <View style={styles.bubbleTop}>
          <Text style={styles.author} numberOfLines={1}>{author}</Text>
          {time ? <Text style={styles.time}>{time}</Text> : null}
        </View>
        <Text style={styles.text}>{comment.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.primaryFixed,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...FONTS.labelMd, color: COLORS.primary, fontWeight: '700' },
  bubble: {
    flex: 1,
    backgroundColor: COLORS.surfaceContainer,
    borderRadius: 14,
    borderTopLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bubbleTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  author: { ...FONTS.labelMd, color: COLORS.onSurface, fontWeight: '700', flex: 1 },
  time: { ...FONTS.labelSm, color: COLORS.outline },
  text: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant },
});
