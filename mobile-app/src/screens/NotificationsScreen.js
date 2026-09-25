import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import { api } from '../services/api';
import { subscribeSocket } from '../services/socket';
import { SOCKET_EVENTS } from '../shared/constants';
import { useI18n } from '../i18n/LanguageContext';
import { localizedTimeAgo } from '../utils/feedUtils';

const TYPE_META = {
  acknowledged: { icon: 'check_circle', color: COLORS.secondary },
  status_update: { icon: 'sync', color: COLORS.primary },
  duplicate_merge: { icon: 'group', color: COLORS.tertiary },
  worker_assigned: { icon: 'construction', color: COLORS.primary },
  resolution_submitted: { icon: 'upload', color: COLORS.primary },
  resolution_approved: { icon: 'verified', color: COLORS.secondary },
  resolution_reopened: { icon: 'sync', color: COLORS.error },
};

export default function NotificationsScreen({ onClose, onOpenIssue }) {
  const { t } = useI18n();
  const [notifications, setNotifications] = useState([]);
  const [status, setStatus] = useState('loading');
  const [refreshing, setRefreshing] = useState(false);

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

  // Refresh in real time when the server pushes a new notification to the
  // citizen's socket room (escalation, status change, resolution, ...).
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
        setNotifications((prev) => prev.map((n) => (n._id === item._id ? { ...n, read: true } : n)));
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
    <View style={styles.root}>
      <View style={[styles.header, SHADOWS.card]}>
        <TouchableOpacity style={styles.backBtn} onPress={onClose}>
          <Icon name="arrow_back" size={22} color={COLORS.onSurfaceVariant} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t('notifications.title')}</Text>
          {unreadCount > 0 && (
            <Text style={styles.sub}>
              {unreadCount} {t('notifications.unread')}
            </Text>
          )}
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity onPress={handleMarkAll} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Text style={styles.markAll}>{t('notifications.markAllRead')}</Text>
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(item) => String(item._id)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Icon name="notifications" size={40} color={COLORS.outline} />
            <Text style={styles.emptyTitle}>{t('notifications.empty')}</Text>
            <Text style={styles.emptySub}>{t('notifications.emptySub')}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const meta = TYPE_META[item.type] || TYPE_META.status_update;
          return (
            <TouchableOpacity
              style={[styles.notifRow, !item.read && styles.notifRowUnread]}
              onPress={() => handleOpen(item)}
              activeOpacity={0.7}
            >
              <View style={[styles.notifIcon, { backgroundColor: meta.color + '18' }]}>
                <Icon name={meta.icon} size={18} color={meta.color} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.notifText, !item.read && styles.notifTextUnread]} numberOfLines={3}>
                  {item.message}
                </Text>
                <Text style={styles.notifTime}>{localizedTimeAgo(item.createdAt, t)}</Text>
              </View>
              {!item.read && <View style={styles.unreadDot} />}
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.outlineVariant,
    gap: 8,
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { ...FONTS.headlineSm, color: COLORS.onSurface },
  sub: { ...FONTS.labelSm, color: COLORS.outline },
  markAll: { ...FONTS.labelLg, color: COLORS.primary, fontWeight: '600' },
  listContent: { padding: 12, flexGrow: 1 },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    marginBottom: 10,
  },
  notifRowUnread: { borderColor: COLORS.primary + '60', backgroundColor: COLORS.primaryFixed + '15' },
  notifIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifText: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, lineHeight: 18 },
  notifTextUnread: { color: COLORS.onSurface, fontWeight: '600' },
  notifTime: { ...FONTS.labelSm, color: COLORS.outline, marginTop: 2 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary, marginTop: 6 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 60 },
  emptyTitle: { ...FONTS.headlineSm, color: COLORS.onSurfaceVariant },
  emptySub: { ...FONTS.bodyMd, color: COLORS.outline, textAlign: 'center', maxWidth: 260 },
});
