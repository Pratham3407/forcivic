import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';

export default function MapScreen({ issues = [], onSelectIssue }) {
  // Group issues by severity for the legend
  const criticalCount = issues.filter(i => i.priorityScore >= 4.5).length;
  const highCount = issues.filter(i => i.priorityScore >= 3.5 && i.priorityScore < 4.5).length;
  const normalCount = issues.filter(i => i.priorityScore < 3.5).length;

  return (
    <View style={styles.container}>
      {/* Map Placeholder — styled as a real map surface */}
      <View style={styles.mapArea}>
        <LinearGradient
          colors={['#E8F5E9', '#C8E6C9', '#A5D6A7']}
          style={styles.mapGradient}
        >
          {/* Grid lines to simulate map */}
          {[0,1,2,3,4,5].map(i => (
            <View key={`h-${i}`} style={[styles.gridLineH, { top: `${(i+1)*14}%` }]} />
          ))}
          {[0,1,2,3,4,5,6].map(i => (
            <View key={`v-${i}`} style={[styles.gridLineV, { left: `${(i+1)*12}%` }]} />
          ))}

          {/* Mock Road Labels */}
          <View style={[styles.roadLabel, { top: '25%', left: '10%' }]}>
            <Text style={styles.roadText}>Main Road</Text>
          </View>
          <View style={[styles.roadLabel, { top: '55%', left: '35%', transform: [{ rotate: '-25deg' }] }]}>
            <Text style={styles.roadText}>Circular Rd</Text>
          </View>

          {/* Issue Pins */}
          {issues.slice(0, 8).map((issue, idx) => {
            const positions = [
              { top: '20%', left: '25%' },
              { top: '35%', left: '60%' },
              { top: '50%', left: '30%' },
              { top: '15%', left: '75%' },
              { top: '65%', left: '55%' },
              { top: '45%', left: '15%' },
              { top: '70%', left: '80%' },
              { top: '30%', left: '45%' },
            ];
            const pos = positions[idx] || { top: '50%', left: '50%' };
            const pinColor = issue.priorityScore >= 4.5 ? COLORS.critical : issue.priorityScore >= 3.5 ? COLORS.warning : COLORS.success;
            return (
              <TouchableOpacity
                key={issue.id}
                style={[styles.pin, pos]}
                onPress={() => onSelectIssue(issue)}
                activeOpacity={0.8}
              >
                <View style={[styles.pinHead, { backgroundColor: pinColor }]}>
                  <Text style={styles.pinEmoji}>{issue.priorityScore >= 4.5 ? '🚨' : issue.priorityScore >= 3.5 ? '⚠️' : '📌'}</Text>
                </View>
                <View style={[styles.pinStem, { backgroundColor: pinColor }]} />
              </TouchableOpacity>
            );
          })}

          {/* Central Label */}
          <View style={styles.mapCenterLabel}>
            <Text style={styles.mapCenterTitle}>Ranchi, Jharkhand</Text>
            <Text style={styles.mapCenterSub}>Pincode 834001 · Live Issue Map</Text>
          </View>
        </LinearGradient>
      </View>

      {/* Legend Bar */}
      <View style={styles.legendBar}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.critical }]} />
          <Text style={styles.legendText}>Critical ({criticalCount})</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.warning }]} />
          <Text style={styles.legendText}>High ({highCount})</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.success }]} />
          <Text style={styles.legendText}>Normal ({normalCount})</Text>
        </View>
      </View>

      {/* Nearby Issues List */}
      <View style={styles.nearbyHeader}>
        <Text style={styles.nearbyTitle}>📍 Nearby Issues</Text>
        <Text style={styles.nearbyCount}>{issues.length} issues</Text>
      </View>
      <ScrollView contentContainerStyle={styles.nearbyList}>
        {issues.slice(0, 5).map((issue) => (
          <TouchableOpacity
            key={issue.id}
            style={styles.nearbyCard}
            onPress={() => onSelectIssue(issue)}
            activeOpacity={0.9}
          >
            <View style={styles.nearbyLeft}>
              <Text style={styles.nearbyCardTitle} numberOfLines={1}>{issue.title}</Text>
              <Text style={styles.nearbyLocation}>{issue.locationName}</Text>
            </View>
            <View style={styles.nearbyRight}>
              <StatusBadge status={issue.status} />
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  mapArea: { height: 300 },
  mapGradient: { flex: 1, position: 'relative', overflow: 'hidden' },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(0,100,0,0.07)',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(0,100,0,0.07)',
  },
  roadLabel: { position: 'absolute' },
  roadText: { fontSize: 9, color: 'rgba(0,80,0,0.35)', ...FONTS.captionBold },
  pin: { position: 'absolute', alignItems: 'center', zIndex: 10 },
  pinHead: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
    ...Platform.select({
      web: { boxShadow: '0 2px 6px rgba(0,0,0,0.2)' },
      default: { elevation: 4 },
    }),
  },
  pinEmoji: { fontSize: 12 },
  pinStem: { width: 3, height: 8, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  mapCenterLabel: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    ...SHADOWS.card,
  },
  mapCenterTitle: { fontSize: 14, color: COLORS.textHigh, ...FONTS.titleBold },
  mapCenterSub: { fontSize: 11, color: COLORS.textLow, marginTop: 1 },
  legendBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slateBorder,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, color: COLORS.textMid, ...FONTS.bodyMedium },
  nearbyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  nearbyTitle: { fontSize: 15, color: COLORS.textHigh, ...FONTS.titleBold },
  nearbyCount: { fontSize: 12, color: COLORS.textLow, ...FONTS.bodyMedium },
  nearbyList: { paddingHorizontal: 16, gap: 8, paddingBottom: 16 },
  nearbyCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.slateBorder,
  },
  nearbyLeft: { flex: 1, marginRight: 10 },
  nearbyCardTitle: { fontSize: 13, color: COLORS.textHigh, ...FONTS.titleBold },
  nearbyLocation: { fontSize: 11, color: COLORS.textLow, marginTop: 3 },
  nearbyRight: {},
});
