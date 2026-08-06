// SVG Icon component using @expo/vector-icons (ships with Expo)
// Uses Ionicons which has great civic/utility icons
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS } from '../theme/colors';

// Category icon mapping using Unicode + styled containers
const ICON_MAP = {
  // Navigation
  home: '🏠',
  feed: '📋',
  map: '🗺️',
  report: '📸',
  timeline: '⏱️',
  profile: '👤',
  bell: '🔔',
  back: '←',
  search: '🔍',
  filter: '⚙️',
  
  // Category Icons
  Construction: '🚧',
  Trash2: '🗑️',
  Droplets: '💧',
  Waves: '🌊',
  Zap: '⚡',
  AlertTriangle: '⚠️',
  Car: '🚗',
  HeartPulse: '🏥',
  Trees: '🌳',
  CloudRain: '🏭',
  Building2: '🏗️',
  Bath: '🚿',
  ShieldAlert: '🛡️',

  // Status & Actions
  check: '✓',
  upvote: '▲',
  phone: '📞',
  camera: '📷',
  pin: '📍',
  star: '⭐',
  trophy: '🏆',
  badge: '🎖️',
  fire: '🔥',
  clock: '⏰',
  shield: '🛡️',
  verified: '✅',
  warning: '⚠️',
  danger: '🚨',
  info: 'ℹ️',
  close: '✕',
  chevronRight: '›',
  plus: '+',
};

export default function Icon({ name, size = 18, color, style }) {
  const emoji = ICON_MAP[name] || '●';
  return (
    <Text style={[{ fontSize: size, lineHeight: size * 1.3 }, color && { color }, style]}>
      {emoji}
    </Text>
  );
}

// Styled icon in a circular container  
export function IconBadge({ name, size = 18, bgColor = COLORS.surfaceDim, color, style }) {
  const containerSize = size * 2;
  return (
    <View
      style={[
        {
          width: containerSize,
          height: containerSize,
          borderRadius: containerSize / 2,
          backgroundColor: bgColor,
          justifyContent: 'center',
          alignItems: 'center',
        },
        style,
      ]}
    >
      <Icon name={name} size={size} color={color} />
    </View>
  );
}
