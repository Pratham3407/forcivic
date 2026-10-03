import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, Pressable, RefreshControl } from 'react-native';
import {
  ArrowLeft,
  BellOff,
  CircleCheck,
  RefreshCw,
  Users,
  Wrench,
  Upload,
  CheckCheck,
  RotateCcw,
} from '../components/icons/lucide';
import { api } from '../services/api';
import { subscribeSocket } from '../services/socket';
import { SOCKET_EVENTS } from '../shared/constants';
import { useI18n } from '../i18n/LanguageContext';
import { COLORS as colors } from '../constants/colors';
import { localizedTimeAgo } from '../utils/feedUtils';

export default function NotificationsScreen({ onClose, onOpenIssue }) {
  const { t } = useI18n();
  const [notifications, setNotifications] = useState([]);
  const [status, setStatus] = useState('loading');
  const [refreshing, setRefreshing] = useState(false);

  const TYPE_META = {
    acknowledged: { Icon: CircleCheck, color: colors.success, bg: 'bg-success/15' },
    status_update: { Icon: RefreshCw, color: colors.primary, bg: 'bg-primary/15' },
    duplicate_merge: { Icon: Users, color: colors.secondary, bg: 'bg-secondary/15' },
    worker_assigned: { Icon: Wrench, color: colors.warning, bg: 'bg-warning/15' },
    resolution_submitted: { Icon: Upload, color: colors.info, bg: 'bg-info/15' },
    resolution_approved: { Icon: CheckCheck, color: colors.success, bg: 'bg-success/15' },
    resolution_reopened: { Icon: RotateCcw, color: colors.error, bg: 'bg-error/15' },
  };

  const load = useCallback(async () => {
    try {
      const data = await api.getNotifications();
      setNotifications(Array.isArray(data) ? data : []);
      setStatus('loaded');
    } catch (err) {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    return subscribeSocket((event) => {
      if (event === SOCKET_EVENTS.NOTIFICATION) load();
    });
  }, [load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const handleOpen = async (item) => {
    if (item && !item.read) {
      try {
        await api.markNotificationRead(item._id);
        setNotifications((prev) =>
          prev.map((n) => (n._id === item._id ? { ...n, read: true } : n))
        );
      } catch {}
    }
    if (onOpenIssue && item?.issueTicketId) onOpenIssue(item.issueTicketId);
  };

  const handleMarkAll = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {}
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <View className="flex-1 bg-base-100">
      <View className="h-14 flex-row items-center gap-2 border-b border-base-300 bg-base-100 px-3">
        <Pressable
          className="h-10 w-10 items-center justify-center rounded-full active:bg-base-200"
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <ArrowLeft size={22} color={colors.baseContent} />
        </Pressable>
        <View className="flex-1">
          <Text className="text-title text-base-content">{t('notifications.title')}</Text>
          {unreadCount > 0 ? (
            <Text className="text-eyebrow text-muted">
              {unreadCount} {t('notifications.unread')}
            </Text>
          ) : null}
        </View>
        {unreadCount > 0 ? (
          <Pressable
            onPress={handleMarkAll}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel={t('notifications.markAllRead')}
          >
            <Text className="text-label font-semibold text-primary">
              {t('notifications.markAllRead')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(item) => String(item._id)}
        contentContainerStyle={{ padding: 12, paddingBottom: 32, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListEmptyComponent={
          <View className="flex-1 items-center justify-center gap-2 pt-16">
            <BellOff size={44} color={colors.muted} />
            <Text className="text-title text-base-content">{t('notifications.empty')}</Text>
            <Text className="max-w-[260px] text-center text-body text-muted">
              {t('notifications.emptySub')}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const meta = TYPE_META[item.type] || TYPE_META.status_update;
          const Glyph = meta.Icon;
          return (
            <Pressable
              className={
                !item.read
                  ? 'mb-2.5 flex-row items-start gap-3 rounded-box border border-primary bg-primary/5 p-3.5'
                  : 'mb-2.5 flex-row items-start gap-3 rounded-box border border-base-300 bg-base-100 p-3.5 active:bg-base-200'
              }
              onPress={() => handleOpen(item)}
              accessibilityRole="button"
            >
              <View
                className="h-9 w-9 items-center justify-center rounded-full bg-base-200"
              >
                <Glyph size={18} color={meta.color} />
              </View>
              <View className="flex-1 gap-0.5">
                <Text
                  className={
                    !item.read
                      ? 'text-body font-semibold text-base-content'
                      : 'text-body text-base-content'
                  }
                  numberOfLines={3}
                >
                  {item.message}
                </Text>
                <Text className="text-eyebrow text-muted">
                  {localizedTimeAgo(item.createdAt, t)}
                </Text>
              </View>
              {!item.read && <View className="mt-1.5 h-2 w-2 rounded-full bg-primary" />}
            </Pressable>
          );
        }}
      />
    </View>
  );
}
