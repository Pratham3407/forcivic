import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, StyleSheet } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import PriorityChip from '../components/PriorityChip';

export default function MapScreen({ issues = [], onSelectIssue }) {
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [activeFilter, setActiveFilter] = useState('open');

  const filters = [
    { key: 'open', label: 'Status: Open', icon: 'filter_list' },
    { key: 'category', label: 'Category' },
    { key: 'priority', label: 'High Priority' },
  ];

  const handleMarkerPress = (issue) => {
    setSelectedIssue(issue);
  };

  const dismissSheet = () => setSelectedIssue(null);

  return (
    <View style={styles.root}>
      {/* Map Area */}
      <View style={styles.mapContainer}>
        {/* Map Background */}
        <View style={styles.mapBg}>
          <View style={styles.mapGrid}>
            {Array.from({ length: 8 }).map((_, i) => (
              <View key={`h${i}`} style={[styles.gridLineH, { top: `${(i + 1) * 12}%` }]} />
            ))}
            {Array.from({ length: 6 }).map((_, i) => (
              <View key={`v${i}`} style={[styles.gridLineV, { left: `${(i + 1) * 16}%` }]} />
            ))}
          </View>

          {/* Markers */}
          {issues.slice(0, 4).map((issue, idx) => {
            const positions = [
              { top: '35%', left: '60%' },
              { top: '55%', left: '25%' },
              { top: '20%', left: '40%' },
              { top: '65%', left: '70%' },
            ];
            const isCritical = issue.priorityScore >= 4.5;
            return (
              <TouchableOpacity
                key={issue.id}
                style={[styles.marker, positions[idx]]}
                onPress={() => handleMarkerPress(issue)}
                activeOpacity={0.85}
              >
                <View style={[styles.markerCircle, isCritical && styles.markerCritical]}>
                  <Icon
                    name={issue.isSafetyHazard ? 'warning' : 'construction'}
                    size={18}
                    color={isCritical ? COLORS.primary : COLORS.onSurfaceVariant}
                  />
                </View>
                {isCritical && <View style={styles.markerPulse} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterBar}
          contentContainerStyle={styles.filterBarContent}
        >
          {filters.map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterChip, activeFilter === f.key && styles.filterChipActive]}
              onPress={() => setActiveFilter(f.key)}
              activeOpacity={0.8}
            >
              {f.icon && (
                <Icon name={f.icon} size={16} color={activeFilter === f.key ? COLORS.onPrimary : COLORS.onSurface} />
              )}
              <Text style={[styles.filterText, activeFilter === f.key && styles.filterTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Zoom Controls */}
        <View style={styles.zoomControls}>
          <TouchableOpacity style={styles.zoomBtn}>
            <Icon name="add" size={22} color={COLORS.onSurface} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.zoomBtn}>
            <Icon name="remove" size={22} color={COLORS.onSurface} />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.zoomBtn, styles.zoomBtnPrimary]}>
            <Icon name="my_location" size={22} color={COLORS.onPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom Sheet */}
      {selectedIssue && (
        <View style={styles.bottomSheet}>
          {/* Drag Handle */}
          <TouchableOpacity style={styles.sheetHandle} onPress={dismissSheet}>
            <View style={styles.sheetHandleBar} />
          </TouchableOpacity>

          <View style={styles.sheetContent}>
            <View style={styles.sheetRow}>
              {/* Thumbnail */}
              <View style={styles.sheetThumb}>
                {selectedIssue.photoUrl ? (
                  <Image source={{ uri: selectedIssue.photoUrl }} style={styles.sheetThumbImg} />
                ) : (
                  <Icon name="construction" size={24} color={COLORS.onSurfaceVariant} />
                )}
              </View>

              <View style={styles.sheetBody}>
                <View style={styles.sheetTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetTitle}>{selectedIssue.title}</Text>
                    <View style={styles.sheetVerify}>
                      <Icon name="verified" size={14} color={COLORS.secondary} />
                      <Text style={styles.sheetVerifyText}>
                        {selectedIssue.duplicateReports > 1 ? `${selectedIssue.duplicateReports} merged reports` : 'Verified report'}
                      </Text>
                    </View>
                  </View>
                  <PriorityChip score={selectedIssue.priorityScore} />
                </View>

                <View style={styles.sheetMeta}>
                  <View style={styles.sheetMetaItem}>
                    <Icon name="distance" size={16} color={COLORS.onSurfaceVariant} />
                    <Text style={styles.sheetMetaText}>Nearby</Text>
                  </View>
                  <View style={styles.sheetMetaItem}>
                    <Icon name="history" size={16} color={COLORS.onSurfaceVariant} />
                    <Text style={styles.sheetMetaText}>{selectedIssue.reportedAt}</Text>
                  </View>
                </View>
              </View>
            </View>

            <Text style={styles.sheetDesc} numberOfLines={2}>{selectedIssue.description}</Text>

            {/* Actions */}
            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={styles.joinBtn}
                onPress={() => {
                  dismissSheet();
                  onSelectIssue(selectedIssue);
                }}
                activeOpacity={0.85}
              >
                <Icon name="group_add" size={20} color={COLORS.onPrimary} />
                <Text style={styles.joinBtnText}>View Details</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.shareBtn}>
                <Icon name="share" size={20} color={COLORS.primary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },

  // Map
  mapContainer: { flex: 1, position: 'relative' },
  mapBg: { flex: 1, backgroundColor: COLORS.surfaceContainerLow },
  mapGrid: { flex: 1, position: 'relative' },
  gridLineH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: COLORS.outlineVariant + '40' },
  gridLineV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: COLORS.outlineVariant + '40' },

  // Markers
  marker: { position: 'absolute', zIndex: 20 },
  markerCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  markerCritical: { borderWidth: 2, borderColor: COLORS.primary },
  markerPulse: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primary + '20' },

  // Filters
  filterBar: { position: 'absolute', top: 16, left: 0, right: 0, zIndex: 10 },
  filterBarContent: { paddingHorizontal: 16, gap: 8, flexDirection: 'row' },
  filterChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterText: { ...FONTS.labelMd, color: COLORS.onSurface },
  filterTextActive: { color: COLORS.onPrimary },

  // Zoom
  zoomControls: { position: 'absolute', right: 16, bottom: 24, gap: 8, zIndex: 20 },
  zoomBtn: { width: 48, height: 48, borderRadius: RADIUS.xl, backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  zoomBtnPrimary: { backgroundColor: COLORS.primary, borderColor: COLORS.primary, marginTop: 4 },

  // Bottom Sheet
  bottomSheet: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 40, backgroundColor: COLORS.surfaceContainerLowest, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderTopColor: COLORS.outlineVariant },
  sheetHandle: { alignItems: 'center', paddingVertical: 8 },
  sheetHandleBar: { width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.outlineVariant },
  sheetContent: { paddingHorizontal: 16, paddingBottom: 24, paddingTop: 8 },
  sheetRow: { flexDirection: 'row', gap: 16 },
  sheetThumb: { width: 96, height: 96, borderRadius: RADIUS.xl, backgroundColor: COLORS.surfaceContainer, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  sheetThumbImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  sheetBody: { flex: 1 },
  sheetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  sheetTitle: { ...FONTS.headlineSm, color: COLORS.onSurface },
  sheetVerify: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  sheetVerifyText: { ...FONTS.labelMd, color: COLORS.secondary },
  sheetMeta: { flexDirection: 'row', gap: 16, marginTop: 8 },
  sheetMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sheetMetaText: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant },
  sheetDesc: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 16, lineHeight: 22 },
  sheetActions: { flexDirection: 'row', gap: 16, marginTop: 24 },
  joinBtn: { flex: 1, height: 48, backgroundColor: COLORS.primary, borderRadius: RADIUS.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  joinBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary },
  shareBtn: { width: 48, height: 48, borderWidth: 1, borderColor: COLORS.outline, borderRadius: RADIUS.xl, alignItems: 'center', justifyContent: 'center' },
});
