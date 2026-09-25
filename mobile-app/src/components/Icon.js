import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { COLORS } from '../theme/colors';

// Material Symbols icon mapping to Unicode/emoji for zero-dependency rendering
const ICON_MAP = {
  // Navigation
  home: '🏠',
  map: '🗺️',
  add_circle: '➕',
  assignment: '📋',
  person: '👤',
  arrow_back: '←',
  arrow_forward: '→',
  // Actions
  notifications: '🔔',
  location_on: '📍',
  near_me: '📌',
  directions: '🧭',
  search: '🔍',
  search_off: '🔎',
  filter_list: '⚙',
  send: '➤',
  fullscreen: '⤢',
  my_location: '◎',
  gps_fixed: '📡',
  gps_off: '🚫',
  location_off: '🚫',
  add: '+',
  remove: '−',
  more_vert: '⋮',
  // Issue types
  warning: '⚠',
  construction: '🔧',
  water_drop: '💧',
  delete: '🗑',
  eco: '🌿',
  park: '🌳',
  // Status
  check: '✓',
  check_circle: '✓',
  verified: '✓',
  verified_user: '🛡',
  sync: '↻',
  pending: '⏳',
  // Content
  thumb_up: '👍',
  chat_bubble: '💬',
  photo_camera: '📷',
  calendar_today: '📅',
  distance: '📏',
  campaign: '📢',
  domain: '🏢',
  group: '👥',
  group_add: '👥',
  add_road: '🛣',
  military_tech: '🏅',
  flag: '🚩',
  // UI
  lock: '🔒',
  mail: '✉',
  visibility: '👁',
  visibility_off: '🚫',
  info: 'ℹ',
  report: '⚠',
  process_chart: '📊',
  leaderboard: '🏆',
  dynamic_feed: '📰',
  account_balance: '🏛',
  // Auth / settings
  translate: '🌐',
  language: '🌐',
  logout: '↪',
  edit: '✎',
  settings: '⚙',
  chevron_right: '›',
  arrow_drop_down: '⌄',
  keyboard_arrow_down: '▾',
  schedule: '🕒',
  add_photo_alternate: '🖼',
  photo_library: '🖼',
  video_library: '🎞',
  play_circle: '▶',
  play_arrow: '▶',
  videocam: '🎥',
  upload: '⬆',
  not_interested: '🚫',
  close: '✕',
  // Report flow (5-step design)
  lightbulb: '💡',
  plumbing: '🚿',
  health_and_safety: '🛡️',
  more_horiz: '⋯',
  auto_awesome: '✨',
  magic_button: '🪄',
  maps_ar: '🗺️',
  progress_activity: '⏳',
  shutter_camera: '📸',
  // Category glyphs (lucide names used by CATEGORIES)
  Construction: '🔧',
  Trash2: '🗑️',
  Droplets: '💧',
  Waves: '🌊',
  Zap: '⚡',
  AlertTriangle: '⚠️',
  Car: '🚗',
  HeartPulse: '❤️',
  Trees: '🌳',
  CloudRain: '🌧️',
  Building2: '🏢',
  Bath: '🛁',
  ShieldAlert: '🛡️',
};

export default function Icon({ name, size = 24, color = COLORS.onSurface, style }) {
  const icon = ICON_MAP[name] || '•';
  return (
    <Text style={[{ fontSize: size * 0.85, color, textAlign: 'center', lineHeight: size }, style]}>
      {icon}
    </Text>
  );
}

// Badge wrapper for icons in circular backgrounds
export function IconBadge({ name, size = 24, color, bgColor, style }) {
  return (
    <View style={[styles.badge, { width: size * 1.6, height: size * 1.6, backgroundColor: bgColor || COLORS.primaryFixed, borderRadius: size }, style]}>
      <Icon name={name} size={size} color={color || COLORS.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
