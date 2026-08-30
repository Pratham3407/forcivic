import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, StyleSheet, Platform } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import PriorityChip from '../components/PriorityChip';
import StatusBadge from '../components/StatusBadge';
import MapView from '../components/MapViewShim';
import IssueMarker from '../components/IssueMarker';
import { getIssueCoords, fitRegionFromIssues, issuesFitZoomMeters } from '../services/geocode';
import { LOCATION_STATUS } from '../hooks/useUserLocation';
import {
  DEFAULT_ISSUE_FILTERS,
  getPriorityLevel,
  getIssueId,
  getCategoryOptions,
  hasValidCoordinates,
} from '../utils/issueFilters';
import { PRIORITY_VISUALS, PRIORITY_MARKER_ICONS, priorityBadgeText } from '../theme/priority';
import { useI18n } from '../i18n/LanguageContext';
import { categoryLabel } from '../i18n';

const DEFAULT_DELTA = 0.02;
// Generic country viewport shown only while waiting for the first GPS fix —
// never treated as the user's location. The user marker only appears once the
// device reports real coordinates.
const INDIA_FALLBACK_REGION = { latitude: 22.9, longitude: 80.6, latitudeDelta: 38, longitudeDelta: 38 };

const STATUS_OPTIONS = (t) => [
  { value: 'all', label: t('home.filterStatusAll') },
  { value: 'open', label: t('home.filterStatusOpen') },
];

const PRIORITY_OPTIONS = (t) => [
  { value: 'all', label: t('home.filterPriorityAll') },
  { value: 'high', label: t('home.filterPriorityHigh') },
  { value: 'medium', label: t('home.filterPriorityMedium') },
  { value: 'low', label: t('home.filterPriorityLow') },
];

// Web fallback: the stylized canvas, location-aware. Centers on the user when
// GPS is available, otherwise on the centroid of the real issue coordinates —
// never on fake pins. Issues without valid coordinates are not rendered.
function MapScreenCanvas({ issues = [], onSelectIssue, coordinates, following, zoomMetersH }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const mappedIssues = useMemo(() => issues.filter(hasValidCoordinates), [issues]);

  const [center, setCenter] = useState(() =>
    coordinates
      ? { latitude: coordinates.latitude, longitude: coordinates.longitude }
      : centroidOfIssueCoords(mappedIssues)
  );

  // Follow mode: keep the canvas centered on the latest user coordinates.
  // Without GPS, center on the issues themselves so the map is still useful.
  useEffect(() => {
    if (following && coordinates) {
      setCenter({ latitude: coordinates.latitude, longitude: coordinates.longitude });
    } else if (!coordinates) {
      setCenter(centroidOfIssueCoords(mappedIssues));
    }
  }, [coordinates, following, mappedIssues]);

  const mPerDegLat = 111320;
  const mPerDegLng = center ? 111320 * Math.cos((center.latitude * Math.PI) / 180) : 111320;

  const toPercent = (lat, lng) => {
    if (!center || size.width === 0 || size.height === 0) return null;
    const dxM = (lng - center.longitude) * mPerDegLng;
    const dyM = (center.latitude - lat) * mPerDegLat;
    const visibleWidthM = zoomMetersH * (size.width / size.height);
    const x = 50 + (dxM / visibleWidthM) * 100;
    const y = 50 + (dyM / zoomMetersH) * 100;
    return { top: `${y}%`, left: `${x}%` };
  };

  return (
    <View
      style={styles.mapBg}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      <View style={styles.mapGrid}>
        {Array.from({ length: 8 }).map((_, i) => (
          <View key={`h${i}`} style={[styles.gridLineH, { top: `${(i + 1) * 12}%` }]} />
        ))}
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={`v${i}`} style={[styles.gridLineV, { left: `${(i + 1) * 16}%` }]} />
        ))}

        {/* User location marker — single, centered while following */}
        {center && (
          <View style={styles.userDotWrap}>
            <View style={styles.userDotPulse} />
            <View style={styles.userDot} />
          </View>
        )}

        {/* Issue markers — only issues with valid coordinates */}
        {mappedIssues.map((issue) => {
          const c = getIssueCoords(issue);
          const pos = toPercent(c.latitude, c.longitude);
          if (!pos) return null;
          const level = getPriorityLevel(issue.priorityScore);
          const visuals = PRIORITY_VISUALS[level.key];
          const key = getIssueId(issue);
          return (
            <TouchableOpacity
              key={key || `${c.latitude.toFixed(5)}-${c.longitude.toFixed(5)}-${issue.title || ''}`}
              style={[styles.marker, pos]}
              onPress={() => onSelectIssue(issue)}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.markerCircle,
                  { backgroundColor: visuals.bg, borderColor: visuals.border },
                  level.key === 'critical' && styles.markerCriticalBorder,
                ]}
              >
                <Icon
                  name={PRIORITY_MARKER_ICONS[level.key]}
                  size={18}
                  color={visuals.text}
                />
                <View style={[styles.markerBadge, { backgroundColor: visuals.border }]}>
                  <Text style={styles.markerBadgeText}>{priorityBadgeText(level.key)}</Text>
                </View>
              </View>
              {level.key === 'critical' && (
                <View style={[styles.markerPulse, { backgroundColor: visuals.border + '20' }]} />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function MapScreen({
  issues = [],
  totalIssues = 0,
  filters = DEFAULT_ISSUE_FILTERS,
  onFiltersChange = () => {},
  onSelectIssue = () => {},
  userLocation = {},
  resumeIssue = null,
  onConsumeResume = () => {},
}) {
  const { t } = useI18n();
  const { coordinates, status, error, refreshLocation, retry, openSettings } = userLocation;

  const [selectedIssue, setSelectedIssue] = useState(null);
  const [following, setFollowing] = useState(true);
  const [manualRegion, setManualRegion] = useState(null);
  // Web canvas zoom defaults to whatever keeps the current issues in view
  // (issue-spread-aware) instead of a fixed 2.2 km viewport that can leave
  // markers off-canvas before GPS arrives.
  const [canvasZoomMeters, setCanvasZoomMeters] = useState(() => issuesFitZoomMeters(issues));

  const mapRef = useRef(null);
  const initAtUserRef = useRef(Boolean(coordinates));
  const centeredOnceRef = useRef(false);

  // Markers only ever come from the (already shared-filtered) issue set, and
  // only issues with valid coordinates are placeable — malformed data can never
  // reach <Marker coordinate={...}> and crash the map.
  const renderableIssues = useMemo(() => issues.filter(hasValidCoordinates), [issues]);

  // Camera framing for the actual issue markers (null when nothing is placeable).
  // Used so the map is never stuck on a country-scale viewport when there is
  // something to show but no GPS fix yet.
  const fitRegion = useMemo(() => fitRegionFromIssues(renderableIssues), [renderableIssues]);

  // First region is the user's coords if already available; otherwise frame the
  // real issue markers; only fall back to the whole-country viewport when there
  // is nothing at all to show. INDIA_FALLBACK_REGION is a placeholder viewport,
  // never a claim about the user's position.
  const initialRegion = coordinates
    ? {
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        latitudeDelta: DEFAULT_DELTA,
        longitudeDelta: DEFAULT_DELTA,
      }
    : fitRegion || INDIA_FALLBACK_REGION;

  // Web fallback zoom: keep the issue set in view when there's no GPS fix.
  // Respects the user's manual zoom (only refits when it drifts >20% away).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    if (coordinates) return;
    setCanvasZoomMeters((prev) => {
      const fit = issuesFitZoomMeters(issues);
      return Math.abs(Math.log(prev / fit)) > 0.2 ? fit : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issues, coordinates]);

  // Category options are derived from the data itself (single source of truth),
  // not a second taxonomy. Keep the active category visible even if the current
  // filtered dataset no longer contains it.
  const categoryOptions = useMemo(() => getCategoryOptions(issues, filters.category), [issues, filters.category]);

  const filterGroups = useMemo(
    () => [
      { key: 'status', label: t('map.filterStatus'), options: STATUS_OPTIONS(t) },
      { key: 'priority', label: t('map.filterPriority'), options: PRIORITY_OPTIONS(t) },
      { key: 'category', label: t('map.filterCategory'), options: categoryOptions },
    ],
    [categoryOptions, t]
  );

  const handleMarkerPress = (issue) => setSelectedIssue(issue);
  const dismissSheet = () => setSelectedIssue(null);

  // Continuity: when a popped issue detail is closed, the App tells us which
  // issue to bring the bottom sheet back for. Re-select it (by id so a refresh
  // can't give us a stale object) and tell the App the resume is handled.
  useEffect(() => {
    if (!resumeIssue) return;
    const resumeId = getIssueId(resumeIssue);
    const found = issues.find((iss) => getIssueId(iss) === resumeId);
    setSelectedIssue(found || resumeIssue);
    onConsumeResume();
  }, [resumeIssue, issues, onConsumeResume]);

  // Toggle one filter group. Tapping the active option clears it back to 'all'.
  // Groups combine with AND (single value per group, all groups applied).
  const toggleGroup = useCallback(
    (groupKey, value) => {
      if (typeof onFiltersChange !== 'function') return;
      onFiltersChange((prev) => {
        const next = { ...prev };
        next[groupKey] = prev[groupKey] === value ? 'all' : value;
        return next;
      });
    },
    [onFiltersChange]
  );

  const clearFilters = useCallback(() => {
    if (typeof onFiltersChange !== 'function') return;
    onFiltersChange({ ...DEFAULT_ISSUE_FILTERS });
  }, [onFiltersChange]);

  // Native camera (web has its own canvas handling):
  // - With a GPS fix: center on the user's real position once (never re-animates
  //   afterwards — follow mode handles updates).
  // - Without a GPS fix: fit the view to the actual issue markers so the map is
  //   never stuck on a country-scale viewport. Refits when backend issues load
  //   in (mock -> live swap) or the filter set changes. fitToCoordinates can
  //   throw on odd inputs, so it's guarded and falls back to the computed region.
  useEffect(() => {
    if (Platform.OS === 'web' || !mapRef.current) return;
    if (coordinates) {
      if (!initAtUserRef.current && !centeredOnceRef.current) {
        centeredOnceRef.current = true;
        setFollowing(true);
        mapRef.current.animateToRegion(
          {
            latitude: coordinates.latitude,
            longitude: coordinates.longitude,
            latitudeDelta: DEFAULT_DELTA,
            longitudeDelta: DEFAULT_DELTA,
          },
          500
        );
      }
      return;
    }
    const placeable = renderableIssues.map(getIssueCoords).filter(Boolean);
    if (!placeable.length) return;
    try {
      mapRef.current.fitToCoordinates(placeable, {
        edgePadding: { top: 150, right: 70, bottom: 140, left: 70 },
        animated: true,
      });
    } catch (err) {
      // Fall back to the computed bounding-box region if the native fit fails.
      if (fitRegion) {
        try {
          mapRef.current.animateToRegion(fitRegion, 500);
        } catch (_) {
          /* camera can stay put — markers remain placeable */
        }
      }
    }
  }, [coordinates, renderableIssues, fitRegion]);

  const zoomBy = useCallback(
    (factor) => {
      if (Platform.OS === 'web') {
        setCanvasZoomMeters((z) => Math.min(20000, Math.max(200, z * factor)));
        return;
      }
      if (!mapRef.current) return;
      const base = manualRegion || initialRegion;
      mapRef.current.animateToRegion(
        {
          ...base,
          latitudeDelta: Math.max(0.002, base.latitudeDelta * factor),
          longitudeDelta: Math.max(0.002, base.longitudeDelta * factor),
        },
        250
      );
    },
    [manualRegion, initialRegion]
  );

  // My Location: always uses the latest device position via the context's
  // refreshLocation — never a stale hardcoded coordinate.
  const handleMyLocation = async () => {
    const latest = await refreshLocation();
    if (!latest) return; // refreshLocation already surfaced the error state
    setFollowing(true);
    if (Platform.OS !== 'web' && mapRef.current) {
      mapRef.current.animateToRegion(
        {
          latitude: latest.latitude,
          longitude: latest.longitude,
          latitudeDelta: DEFAULT_DELTA,
          longitudeDelta: DEFAULT_DELTA,
        },
        400
      );
    }
  };

  const isWeb = Platform.OS === 'web';

  // Blocking location errors (permission / services / GPS failure)
  const blockingCard = (() => {
    if (status === LOCATION_STATUS.DENIED) {
      return { icon: 'location_off', title: t('map.locationPermissionRequired'), message: error?.message || t('map.allowLocationAccess'), actions: [{ label: t('map.retry'), onPress: retry }] };
    }
    if (status === LOCATION_STATUS.PERMANENTLY_DENIED) {
      return { icon: 'location_off', title: t('map.locationAccessBlocked'), message: error?.message || t('map.enableLocationPermission'), actions: [{ label: t('map.retry'), onPress: retry }, { label: t('map.openSettings'), onPress: openSettings, primary: true }] };
    }
    if (status === LOCATION_STATUS.SERVICES_DISABLED) {
      return { icon: 'gps_off', title: t('map.locationServicesDisabled'), message: error?.message || t('map.turnOnLocationServices'), actions: [{ label: t('map.retry'), onPress: retry }] };
    }
    if (status === LOCATION_STATUS.ERROR && error && error.code === 'GpsError') {
      return { icon: 'gps_off', title: t('map.couldNotGetLocation'), message: error?.message || t('map.checkGpsNetwork'), actions: [{ label: t('map.retry'), onPress: retry }] };
    }
    return null;
  })();

  const showLocatingChip = status === LOCATION_STATUS.REQUESTING;
  const showPincodeUnavailableChip =
    status === LOCATION_STATUS.GRANTED && error && error.code === 'PincodeUnavailable';

  const noIssuesAtAll = issues.length === 0 && totalIssues === 0;
  const noIssuesAfterFilter = issues.length === 0 && totalIssues > 0;

  return (
    <View style={styles.root}>
      {/* Map Area */}
      <View style={styles.mapContainer}>
        {isWeb ? (
          <MapScreenCanvas
            issues={issues}
            onSelectIssue={handleMarkerPress}
            coordinates={coordinates}
            following={following}
            zoomMetersH={canvasZoomMeters}
          />
        ) : (
          <MapView
            ref={mapRef}
            style={styles.nativeMap}
            initialRegion={initialRegion}
            showsUserLocation
            showsMyLocationButton={false}
            followsUserLocation={following}
            onPanDrag={() => setFollowing(false)}
            onPress={() => setFollowing(false)}
            onRegionChangeComplete={setManualRegion}
          >
            {renderableIssues.map((issue) => {
              const c = getIssueCoords(issue);
              const level = getPriorityLevel(issue.priorityScore);
              const visuals = PRIORITY_VISUALS[level.key];
              const key = getIssueId(issue);
              return (
                <IssueMarker
                  key={key || `${c.latitude.toFixed(5)}-${c.longitude.toFixed(5)}-${issue.title || ''}`}
                  coordinate={c}
                  onPress={() => handleMarkerPress(issue)}
                >
                  <View
                    style={[
                      styles.markerCircle,
                      { backgroundColor: visuals.bg, borderColor: visuals.border },
                      level.key === 'critical' && styles.markerCriticalBorder,
                    ]}
                  >
                    <Icon
                      name={PRIORITY_MARKER_ICONS[level.key]}
                      size={18}
                      color={visuals.text}
                    />
                    <View style={[styles.markerBadge, { backgroundColor: visuals.border }]}>
                      <Text style={styles.markerBadgeText}>{priorityBadgeText(level.key)}</Text>
                    </View>
                  </View>
                  {level.key === 'critical' && (
                    <View style={[styles.markerPulse, { backgroundColor: visuals.border + '20' }]} />
                  )}
                </IssueMarker>
              );
            })}
          </MapView>
        )}

        {/* Filter Chips — the ONE filter UI. Groups combine with AND. */}
        <View style={styles.filterArea}>
          {filterGroups.map((group) => (
            <View key={group.key} style={styles.filterGroup}>
              <Text style={styles.filterGroupLabel}>{group.label}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterGroupContent}
              >
                {group.options.map((opt) => {
                  const active = filters[group.key] === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      onPress={() => toggleGroup(group.key, opt.value)}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.filterText, active && styles.filterTextActive]}>{opt.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          ))}
        </View>

        {/* Empty states — no stale markers, a clear message instead */}
        {(noIssuesAtAll || noIssuesAfterFilter) && (
          <View style={styles.emptyOverlay}>
            <Icon name="map" size={34} color={COLORS.outline} />
            <Text style={styles.emptyTitle}>
              {noIssuesAfterFilter ? t('map.noMatch') : t('home.noIssues')}
            </Text>
            {noIssuesAfterFilter && (
              <TouchableOpacity style={styles.emptyAction} onPress={clearFilters} activeOpacity={0.8}>
                <Text style={styles.emptyActionText}>{t('map.clear')}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Location status card / chips */}
        {blockingCard ? (
          <View style={[styles.statusCard, SHADOWS.card]}>
            <View style={styles.statusCardIcon}>
              <Icon name={blockingCard.icon} size={22} color={COLORS.onSurfaceVariant} />
            </View>
            <View style={styles.statusCardBody}>
              <Text style={styles.statusCardTitle}>{blockingCard.title}</Text>
              <Text style={styles.statusCardMsg}>{blockingCard.message}</Text>
            </View>
            <View style={styles.statusCardActions}>
              {blockingCard.actions.map((action) => (
                <TouchableOpacity
                  key={action.label}
                  style={[styles.statusCardBtn, action.primary && styles.statusCardBtnPrimary]}
                  onPress={action.onPress}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.statusCardBtnText, action.primary && { color: COLORS.onPrimary }]}>
                    {action.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : (
          <>
            {showLocatingChip && (
              <View style={styles.smallChip}>
                <Icon name="gps_fixed" size={14} color={COLORS.primary} />
                <Text style={styles.smallChipText}>{t('home.detectingLocation')}</Text>
              </View>
            )}
            {showPincodeUnavailableChip && (
              <View style={styles.smallChip}>
                <Icon name="info" size={14} color={COLORS.warning} />
                <Text style={styles.smallChipText}>{t('map.pincodeUnavailable')}</Text>
              </View>
            )}
          </>
        )}

        {/* Zoom Controls */}
        <View style={styles.zoomControls}>
          <TouchableOpacity style={styles.zoomBtn} onPress={() => zoomBy(0.5)} activeOpacity={0.8}>
            <Icon name="add" size={22} color={COLORS.onSurface} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.zoomBtn} onPress={() => zoomBy(2)} activeOpacity={0.8}>
            <Icon name="remove" size={22} color={COLORS.onSurface} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.zoomBtn, styles.zoomBtnPrimary, following && styles.zoomBtnActive]}
            onPress={handleMyLocation}
            activeOpacity={0.8}
          >
            <Icon name="my_location" size={22} color={COLORS.onPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom Sheet */}
      {selectedIssue && (
        <View style={styles.bottomSheet}>
          <View style={styles.sheetHandleArea}>
            <TouchableOpacity style={styles.sheetHandle} onPress={dismissSheet} hitSlop={{ top: 8, bottom: 8, left: 24, right: 24 }}>
              <View style={styles.sheetHandleBar} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.sheetCloseBtn} onPress={dismissSheet} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Icon name="close" size={22} color={COLORS.onSurfaceVariant} />
            </TouchableOpacity>
          </View>

          <View style={styles.sheetContent}>
            <View style={styles.sheetRow}>
              <View style={styles.sheetThumb}>
                {selectedIssue.photoUrl ? (
                  <View>
                    <Image source={{ uri: selectedIssue.photoUrl }} style={styles.sheetThumbImg} />
                    {Array.isArray(selectedIssue.media) && selectedIssue.media.some((m) => m && m.type === 'video') && (
                      <View style={styles.sheetVideoBadge}>
                        <Icon name="play_arrow" size={18} color={COLORS.onPrimary} />
                      </View>
                    )}
                  </View>
                ) : (
                  <Icon name="construction" size={24} color={COLORS.onSurfaceVariant} />
                )}
              </View>

              <View style={styles.sheetBody}>
                <View style={styles.sheetTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetTitle}>{selectedIssue.title}</Text>
                    <View style={styles.sheetTags}>
                      <StatusBadge status={selectedIssue.status} />
                      {selectedIssue.category ? (
                        <Text style={styles.sheetCategory} numberOfLines={1}>{categoryLabel(t, selectedIssue.category)}</Text>
                      ) : null}
                    </View>
                  </View>
                  <PriorityChip score={selectedIssue.priorityScore} />
                </View>

                <View style={styles.sheetMeta}>
                  <View style={styles.sheetMetaItem}>
                    <Icon name="distance" size={16} color={COLORS.onSurfaceVariant} />
                    <Text style={styles.sheetMetaText}>{t('map.nearby')}</Text>
                  </View>
                  <View style={styles.sheetMetaItem}>
                    <Icon name="history" size={16} color={COLORS.onSurfaceVariant} />
                    <Text style={styles.sheetMetaText}>{selectedIssue.reportedAt}</Text>
                  </View>
                </View>
              </View>
            </View>

            <Text style={styles.sheetDesc} numberOfLines={2}>{selectedIssue.description}</Text>
            {selectedIssue.locationName ? (
              <View style={styles.sheetLocationRow}>
                <Icon name="near_me" size={14} color={COLORS.onSurfaceVariant} />
                <Text style={styles.sheetLocationText} numberOfLines={1}>{selectedIssue.locationName}</Text>
              </View>
            ) : null}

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
                <Text style={styles.joinBtnText}>{t('map.viewDetails')}</Text>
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
  root: { flex: 1, backgroundColor: COLORS.bg, zIndex: 0 },

  // Map
  mapContainer: { flex: 1, position: 'relative' },
  nativeMap: { flex: 1 },
  mapBg: { flex: 1, backgroundColor: COLORS.surfaceContainerLow },
  mapGrid: { flex: 1, position: 'relative' },
  gridLineH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: COLORS.outlineVariant + '40' },
  gridLineV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: COLORS.outlineVariant + '40' },

  // User location dot (canvas fallback)
  userDotWrap: { position: 'absolute', top: '50%', left: '50%', width: 44, height: 44, marginLeft: -22, marginTop: -22, alignItems: 'center', justifyContent: 'center', zIndex: 30 },
  userDotPulse: { position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primary + '25' },
  userDot: { width: 18, height: 18, borderRadius: 9, backgroundColor: COLORS.primary, borderWidth: 3, borderColor: '#ffffff' },

  // Markers
  marker: { position: 'absolute', zIndex: 20 },
  markerCircle: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  markerCriticalBorder: { borderWidth: 2 },
  markerBadge: { position: 'absolute', bottom: -2, right: -2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#ffffff' },
  markerBadgeText: { color: '#ffffff', fontSize: 9, fontWeight: '800', lineHeight: 12 },
  markerPulse: { position: 'absolute', width: 40, height: 40, borderRadius: 20 },

  // Filters — single source of truth, controlled from App state
  filterArea: { position: 'absolute', top: 8, left: 0, right: 0, zIndex: 35, gap: 6 },
  filterGroup: { flexDirection: 'row', alignItems: 'center' },
  filterGroupLabel: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, width: 58, textAlign: 'right', marginRight: 6, textTransform: 'uppercase', letterSpacing: 0.6 },
  filterGroupContent: { gap: 6, paddingRight: 16 },
  filterChip: { backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, paddingHorizontal: 12, paddingVertical: 5, borderRadius: RADIUS.full },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterText: { ...FONTS.labelMd, color: COLORS.onSurface },
  filterTextActive: { color: COLORS.onPrimary },

  // Empty state
  emptyOverlay: { position: 'absolute', top: 150, left: 32, right: 32, zIndex: 25, alignItems: 'center', gap: 8, backgroundColor: COLORS.surfaceContainerLowest + 'F2', borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 20, ...SHADOWS.card },
  emptyTitle: { ...FONTS.headlineSm, color: COLORS.onSurface, textAlign: 'center' },
  emptyAction: { marginTop: 4, backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADIUS.lg },
  emptyActionText: { ...FONTS.labelMd, color: COLORS.onPrimary, fontWeight: '700' },

  // Location status card
  statusCard: { position: 'absolute', top: 120, left: 16, right: 16, zIndex: 30, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 14 },
  statusCardIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.surfaceContainerHigh, alignItems: 'center', justifyContent: 'center' },
  statusCardBody: { flex: 1, gap: 2 },
  statusCardTitle: { ...FONTS.labelLg, color: COLORS.onSurface },
  statusCardMsg: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, lineHeight: 16 },
  statusCardActions: { gap: 6 },
  statusCardBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.outlineVariant, alignItems: 'center' },
  statusCardBtnPrimary: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  statusCardBtnText: { ...FONTS.labelMd, color: COLORS.primary },

  // Small status chips
  smallChip: { position: 'absolute', top: 124, alignSelf: 'center', zIndex: 30, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.outlineVariant, paddingHorizontal: 12, paddingVertical: 6, ...SHADOWS.card },
  smallChipText: { ...FONTS.labelMd, color: COLORS.onSurface },

  // Zoom
  zoomControls: { position: 'absolute', right: 16, bottom: 24, gap: 8, zIndex: 20 },
  zoomBtn: { width: 48, height: 48, borderRadius: RADIUS.xl, backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  zoomBtnPrimary: { backgroundColor: COLORS.primary, borderColor: COLORS.primary, marginTop: 4 },
  zoomBtnActive: { borderColor: COLORS.secondary, borderWidth: 2 },

  // Bottom Sheet
  bottomSheet: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 50, backgroundColor: COLORS.surfaceContainerLowest, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderTopColor: COLORS.outlineVariant },
  sheetHandleArea: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingTop: 8, paddingHorizontal: 8 },
  sheetHandle: { alignItems: 'center', paddingVertical: 8 },
  sheetCloseBtn: { position: 'absolute', right: 8, top: 8, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surfaceContainer },
  sheetHandleBar: { width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.outlineVariant },
  sheetContent: { paddingHorizontal: 16, paddingBottom: 24, paddingTop: 8 },
  sheetRow: { flexDirection: 'row', gap: 16 },
  sheetThumb: { width: 96, height: 96, borderRadius: RADIUS.xl, backgroundColor: COLORS.surfaceContainer, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  sheetThumbImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  sheetVideoBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.8)',
  },
  sheetBody: { flex: 1 },
  sheetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  sheetTitle: { ...FONTS.headlineSm, color: COLORS.onSurface },
  sheetTags: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  sheetCategory: { ...FONTS.labelMd, color: COLORS.onSurfaceVariant, flexShrink: 1 },
  sheetVerify: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  sheetVerifyText: { ...FONTS.labelMd, color: COLORS.secondary },
  sheetMeta: { flexDirection: 'row', gap: 16, marginTop: 8 },
  sheetMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sheetMetaText: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant },
  sheetDesc: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 16, lineHeight: 22 },
  sheetLocationRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  sheetLocationText: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, flex: 1 },
  sheetActions: { flexDirection: 'row', gap: 16, marginTop: 24 },
  joinBtn: { flex: 1, height: 48, backgroundColor: COLORS.primary, borderRadius: RADIUS.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  joinBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary },
  shareBtn: { width: 48, height: 48, borderWidth: 1, borderColor: COLORS.outline, borderRadius: RADIUS.xl, alignItems: 'center', justifyContent: 'center' },
});
