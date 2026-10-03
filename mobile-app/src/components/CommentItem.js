import React from 'react';
import { View, Text } from 'react-native';
import { useI18n } from '../i18n/LanguageContext';
import { localizedTimeAgo } from '../utils/feedUtils';

export default function CommentItem({ comment }) {
  const { t } = useI18n();
  if (!comment) return null;
  const author = comment.authorName || comment.name || 'Citizen';
  const time = localizedTimeAgo(comment.createdAt, t);

  return (
    <View className="mb-3 flex-row gap-2.5">
      <View className="h-8 w-8 items-center justify-center rounded-full bg-primary-container">
        <Text className="text-label font-bold text-primary-container-content">
          {author.charAt(0).toUpperCase()}
        </Text>
      </View>
      <View className="flex-1 rounded-box rounded-tl-sm border border-base-300 bg-base-200 px-3 py-2.5">
        <View className="mb-0.5 flex-row items-center justify-between">
          <Text className="flex-1 text-label font-bold text-base-content" numberOfLines={1}>
            {author}
          </Text>
          {time ? <Text className="text-eyebrow text-muted">{time}</Text> : null}
        </View>
        <Text className="text-body text-base-content">{comment.text}</Text>
      </View>
    </View>
  );
}
