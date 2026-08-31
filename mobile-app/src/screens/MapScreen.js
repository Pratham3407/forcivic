import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, Pressable, ScrollView, TextInput, Image, ActivityIndicator, StyleSheet, Platform, Animated, Easing, PanResponder, Dimensions, Linking } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import { resolveMediaUrl } from '../services/api';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import MapView from '../components/MapViewShim';
import IssueMarker from '../components/IssueMarker';
import OptionPicker from '../components/OptionPicker';
import PressableScale from '../components/PressableScale';
import { getIssueCoords, fitRegionFromIssues, issuesFitZoomMeters, distanceMeters, centroidOfIssueCoords } from '../services/geocode';
import { LOCATION_STATUS } from '../hooks/useUserLocation';
import {
  DEFAULT_ISSUE_FILTERS,
  getPriorityLevel,
  getIssueId,
  getCategoryOptions,
  hasValidCoordinates,
} from '../utils/issueFilters';
import { PRIORITY_VISUALS, PIN_VISUALS, PRIORITY_MARKER_ICONS, priorityBadgeText } from '../theme/priority';
import { localizedTimeAgo, formatDistance } from '../utils/feedUtils';
import { useI18n } from '../i18n/LanguageContext';
import { categoryLabel } from '../i18n';

const DEFAULT_DELTA = 0.02;
// Generic country viewport shown only while waiting for the first GPS fix —
// never treated as the user's location. The user marker only appears once the
// device reports real coordinates.
const INDIA_FALLBACK_REGION = { latitude: 22.9, longitude: 80.6, latitudeDelta: 38, longitudeDelta: 38 };

const STATUS_OPTIONS = (t) => [
  { value: 'all', label: t('map.all') },
  { value: 'open', label: t('home.filterStatusOpen') },
];

const PRIORITY_OPTIONS = (t) => [
  { value: 'all', label: t('map.all') },
  { value: 'high', label: t('map.priorityHigh') },
  { value: 'medium', label: t('map.priorityMedium') },
  { value: 'low', label: t('map.priorityLow') },
];

// Teardrop map pin — icon circle + stem. Critical pins get an expanding pulse
// ring (Animated.loop). Shared by the native markers and the web canvas so the
// two platforms can never disagree about how an issue looks.
function IssuePin({ levelKey, isActive }) {
  const pin = PIN_VISUALS[levelKey] || PIN_VISUALS.low;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (levelKey !== 'critical') return undefined;
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [levelKey, pulse]);

  return (
    <View style={styles.pinWrap}>
      {levelKey === 'critical' && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pinPulse,
            {
              borderColor: pin.ring,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }],
            },
          ]}
        />
      )}
      <View style={[styles.pinStem, { backgroundColor: pin.bg }]} />
      <View
        style={[
          styles.pinCircle,
          { backgroundColor: pin.bg, borderColor: pin.ring },
          isActive && styles.pinCircleActive,
        ]}
      >
        <Icon name={PRIORITY_MARKER_ICONS[levelKey]} size={17} color={pin.fg} />
        <View style={[styles.pinBadge, { backgroundColor: pin.ring }]}>
          <Text style={styles.pinBadgeText}>{priorityBadgeText(levelKey)}</Text>
        </View>
      </View>
    </View>
  );
}

// Web fallback: the stylized canvas, location-aware. Centers on the user when
// GPS is available, otherwise on the centroid of the real issue coordinates —
// never on fake pins. Issues without valid coordinates are not rendered.
function MapScreenCanvas({ issues = [], onSelectIssue, onBackgroundPress, coordinates, following, zoomMetersH, selectedId }) {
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
        {/* Tap any empty map area to close the issue preview; markers sit on top */}
        <Pressable onPress={onBackgroundPress} style={StyleSheet.absoluteFill} />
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
          const key = getIssueId(issue);
          const isActive = Boolean(selectedId && key === selectedId);
          return (
            <TouchableOpacity
              key={key || `${c.latitude.toFixed(5)}-${c.longitude.toFixed(5)}-${issue.title || ''}`}
              style={[styles.marker, pos]}
              onPress={() => onSelectIssue(issue)}
              activeOpacity={0.85}
            >
              <IssuePin levelKey={level.key} isActive={isActive} />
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
  const [sheetOpen, setSheetOpen] = useState(false);
  const [following, setFollowing] = useState(true);
  const [search, setSearch] = useState('');
  const [picker, setPicker] = useState(null);
  const [manualRegion, setManualRegion] = useState(null);
  // Web canvas zoom defaults to whatever keeps the current issues in view
  // (issue-spread-aware) instead of a fixed 2.2 km viewport that can leave
  // markers off-canvas before GPS arrives.
  const [canvasZoomMeters, setCanvasZoomMeters] = useState(() => issuesFitZoomMeters(issues));

  const mapRef = useRef(null);
  const initAtUserRef = useRef(Boolean(coordinates));
  const centeredOnceRef = useRef(false);

  // Bottom sheet slide — translateY 0 (visible) <-> sheet height (hidden).
  const slideAnim = useRef(new Animated.Value(1)).current;
  // Until the sheet is measured, assume it can be as tall as the screen so the
  // very first open starts fully off-screen (an underestimated guess peeks).
  const [sheetHeight, setSheetHeight] = useState(() => Dimensions.get('window').height);
  const sheetHeightRef = useRef(sheetHeight);
  const [sheetPhotoFailed, setSheetPhotoFailed] = useState(false);
  const [descTruncated, setDescTruncated] = useState(false);

  useEffect(() => {
    sheetHeightRef.current = sheetHeight;
  }, [sheetHeight]);

  // Pull-to-dismiss: the whole sheet follows the finger; releasing past ~35% of
  // its height (or a fast downward flick) closes it, otherwise it springs back.
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) =>
        Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_evt, g) => {
        const h = sheetHeightRef.current || 1;
        slideAnim.setValue(Math.max(0, Math.min(1, 1 - g.dy / h)));
      },
      onPanResponderRelease: (_evt, g) => {
        const h = sheetHeightRef.current || 1;
        const shouldClose = g.dy > 120 || g.dy > h * 0.35 || (g.vy > 0.8 && g.dy > 40);
        if (shouldClose) {
          setSelectedIssue(null);
          return;
        }
        Animated.spring(slideAnim, {
          toValue: 0,
          friction: 6,
          tension: 60,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  // Local search is a thin client-side filter over the (already App-filtered)
  // dataset — matches what the Home screen search does, but scoped to the map.
  const searchQuery = search.trim().toLowerCase();
  const visibleOnMap = useMemo(() => {
    if (!searchQuery) return issues;
    return issues.filter(
      (i) =>
        (i.title || '').toLowerCase().includes(searchQuery) ||
        (i.locationName || '').toLowerCase().includes(searchQuery) ||
        (i.description || '').toLowerCase().includes(searchQuery) ||
        String(i.pincode || '').includes(searchQuery) ||
        (i.reportedBy?.name || i.reportedByName || '').toLowerCase().includes(searchQuery) ||
        (i.category || i.categoryId || '').toLowerCase().includes(searchQuery)
    );
  }, [issues, searchQuery]);

  // Markers only ever come from the visible set, and only issues with valid
  // coordinates are placeable — malformed data can never reach
  // <Marker coordinate={...}> and crash the map.
  const renderableIssues = useMemo(() => visibleOnMap.filter(hasValidCoordinates), [visibleOnMap]);

  // Camera framing for the actual issue markers (null when nothing is placeable).
  const fitRegion = useMemo(() => fitRegionFromIssues(renderableIssues), [renderableIssues]);

  const selectedId = getIssueId(selectedIssue);

  // Category options are derived from the data itself (single source of truth)
  // and localized for the chip/picker UI. Keep the active category visible even
  // if the current filtered dataset no longer contains it.
  const categoryOptions = useMemo(() => {
    const raw = getCategoryOptions(issues, filters.category);
    return raw.map((o) =>
      o.value === 'all' ? { value: 'all', label: t('map.all') } : { value: o.value, label: categoryLabel(t, o.value) }
    );
  }, [issues, filters.category, t]);

  const filterGroups = useMemo(
    () => [
      { key: 'status', label: t('map.filterStatus'), options: STATUS_OPTIONS(t) },
      { key: 'priority', label: t('map.filterPriority'), options: PRIORITY_OPTIONS(t) },
      { key: 'category', label: t('map.filterCategory'), options: categoryOptions },
    ],
    [categoryOptions, t]
  );

  const hasActiveFilters =
    filters.status !== 'all' || filters.priority !== 'all' || filters.category !== 'all';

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
      const fit = issuesFitZoomMeters(visibleOnMap);
      return Math.abs(Math.log(prev / fit)) > 0.2 ? fit : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleOnMap, coordinates]);

  const showSheet = (issue) => {
    setDescTruncated(false);
    setSelectedIssue(issue);
    setFollowing(false);
  };
  const dismissSheet = () => setSelectedIssue(null);

  // Sheet slide animation: open animates in, close animates out before unmount.
  useEffect(() => {
    if (selectedIssue) {
      setSheetPhotoFailed(false);
      setSheetOpen(true);
      slideAnim.setValue(1);
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (sheetOpen) {
      Animated.timing(slideAnim, {
        toValue: 1,
        duration: 160,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(() => setSheetOpen(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIssue]);

  // Continuity: when a popped issue detail is closed, the App tells us which
  // issue to bring the bottom sheet back for. Re-select it (by id so a refresh
  // can't give us a stale object) and tell the App the resume is handled.
  useEffect(() => {
    if (!resumeIssue) return;
    const resumeId = getIssueId(resumeIssue);
    const found = visibleOnMap.find((iss) => getIssueId(iss) === resumeId);
    setSelectedIssue(found || resumeIssue);
    onConsumeResume();
  }, [resumeIssue, visibleOnMap, onConsumeResume]);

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

  const openPicker = (group) => setPicker({ type: group.key, title: group.label, options: group.options });
  const closePicker = () => setPicker(null);
  const pickerSelectedLabel =
    picker && (picker.options.find((o) => o.value === filters[picker.type]) || {}).label;

  const handlePickerSelect = (label) => {
    if (!picker) return;
    const opt = picker.options.find((o) => o.label === label);
    if (opt) toggleGroup(picker.type, opt.value);
    setPicker(null);
  };

  // Native camera (web has its own canvas handling): center once on GPS, or fit
  // to the real issue markers when no fix is available. fitToCoordinates can
  // throw on odd inputs, so it's guarded and falls back to the computed region.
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
  const noIssuesAfterFilter = visibleOnMap.length === 0 && totalIssues > 0;

  // Bottom sheet content helpers
  const sheetDist = (() => {
    if (!selectedIssue) return null;
    const c = getIssueCoords(selectedIssue);
    if (!coordinates || !c) return null;
    return formatDistance(distanceMeters(coordinates, c));
  })();
  const sheetTimeAgo = selectedIssue ? localizedTimeAgo(selectedIssue.reportedAt, t) : '';
  const openDirections = () => {
    const c = selectedIssue ? getIssueCoords(selectedIssue) : null;
    if (!c) return;
    Linking.openURL(`https://www.google.com/maps?q=${c.latitude},${c.longitude}`).catch(() => {});
  };
  const sheetConfirms = selectedIssue && Number.isFinite(selectedIssue.duplicateReports)
    ? selectedIssue.duplicateReports
    : 0;
  const sheetPriority = selectedIssue ? PRIORITY_VISUALS[getPriorityLevel(selectedIssue.priorityScore).key] : null;
  const sheetPriorityLabel = selectedIssue
    ? (() => {
        const k = getPriorityLevel(selectedIssue.priorityScore).key;
        if (k === 'critical') return t('map.urgent');
        if (k === 'high') return t('map.priorityHigh');
        if (k === 'medium') return t('map.priorityMedium');
        return t('map.priorityLow');
      })()
    : '';

  return (
    <View style={styles.root}>
      {/* Map Area */}
      <View style={styles.mapContainer}>
        {isWeb ? (
          <MapScreenCanvas
            issues={visibleOnMap}
            onSelectIssue={showSheet}
            onBackgroundPress={dismissSheet}
            coordinates={coordinates}
            following={following}
            zoomMetersH={canvasZoomMeters}
            selectedId={selectedId}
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
            onPress={() => {
              setFollowing(false);
              setSelectedIssue(null);
            }}
            onRegionChangeComplete={setManualRegion}
          >
            {renderableIssues.map((issue) => {
              const c = getIssueCoords(issue);
              const level = getPriorityLevel(issue.priorityScore);
              const key = getIssueId(issue);
              const isActive = Boolean(selectedId && key === selectedId);
              return (
                <IssueMarker
                  key={key || `${c.latitude.toFixed(5)}-${c.longitude.toFixed(5)}-${issue.title || ''}`}
                  coordinate={c}
                  anchor={{ x: 0.5, y: 0.85 }}
                  onPress={() => showSheet(issue)}
                  alwaysTrack={level.key === 'critical'}
                >
                  <IssuePin levelKey={level.key} isActive={isActive} />
                </IssueMarker>
              );
            })}
          </MapView>
        )}

        {/* Search + filter chip rail (floating over the map) */}
        <View style={styles.topControls}>
          <View style={[styles.searchBar, SHADOWS.card]}>
            <Icon name="search" size={18} color={COLORS.outline} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={t('home.searchPlaceholder')}
              placeholderTextColor={COLORS.outline}
            />
            {search.length > 0 && (
              <PressableScale
                style={styles.searchClear}
                onPress={() => setSearch('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Icon name="close" size={18} color={COLORS.onSurfaceVariant} />
              </PressableScale>
            )}
          </View>

          <View style={styles.rail}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.railContent}
            >
              {filterGroups.map((group) => {
                const activeValue = filters[group.key];
                const active = activeValue !== 'all';
                const valueLabel = (group.options.find((o) => o.value === activeValue) || {}).label || t('map.all');
                return (
                  <PressableScale
                    key={group.key}
                    style={[styles.railChip, active && styles.railChipActive]}
                    onPress={() => openPicker(group)}
                    scaleTo={0.94}
                  >
                    <Icon name="filter_list" size={15} color={active ? COLORS.onPrimary : COLORS.primary} />
                    <Text style={[styles.railChipText, active && styles.railChipTextActive]} numberOfLines={1}>
                      {active ? `${group.label}: ${valueLabel}` : group.label}
                    </Text>
                    <Icon name="keyboard_arrow_down" size={16} color={active ? COLORS.onPrimary : COLORS.onSurfaceVariant} />
                  </PressableScale>
                );
              })}
              {hasActiveFilters && (
                <PressableScale style={styles.railChipClear} onPress={clearFilters} scaleTo={0.94}>
                  <Icon name="close" size={15} color={COLORS.onSurfaceVariant} />
                  <Text style={styles.railChipClearText}>{t('map.clear')}</Text>
                </PressableScale>
              )}
            </ScrollView>
          </View>
        </View>

        {/* Empty states — no stale markers, a clear message instead */}
        {(noIssuesAtAll || noIssuesAfterFilter) && (
          <View style={styles.emptyOverlay}>
            <Icon name="map" size={34} color={COLORS.outline} />
            <Text style={styles.emptyTitle}>
              {noIssuesAfterFilter ? t('map.noMatch') : t('home.noIssues')}
            </Text>
            {noIssuesAfterFilter && (
              <PressableScale style={styles.emptyAction} onPress={clearFilters} scaleTo={0.95}>
                <Icon name="close" size={15} color={COLORS.onPrimary} />
                <Text style={styles.emptyActionText}>{t('map.clear')}</Text>
              </PressableScale>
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

        {/* Zoom + My Location controls */}
        <View style={styles.zoomControls}>
          <View style={styles.zoomCard}>
            <PressableScale style={styles.zoomBtn} onPress={() => zoomBy(0.5)} scaleTo={0.9}>
              <Icon name="add" size={22} color={COLORS.onSurface} />
            </PressableScale>
            <View style={styles.zoomDivider} />
            <PressableScale style={styles.zoomBtn} onPress={() => zoomBy(2)} scaleTo={0.9}>
              <Icon name="remove" size={22} color={COLORS.onSurface} />
            </PressableScale>
          </View>
          <PressableScale
            style={[styles.zoomBtn, styles.zoomBtnPrimary, following && styles.zoomBtnActive]}
            onPress={handleMyLocation}
            scaleTo={0.9}
          >
            <Icon name="my_location" size={22} color={COLORS.onPrimary} />
          </PressableScale>
        </View>
      </View>

      {/* Bottom Sheet — Issue Preview */}
      {sheetOpen && selectedIssue && (
        <Animated.View
          style={[
            styles.bottomSheet,
            {
              transform: [
                { translateY: slideAnim.interpolate({ inputRange: [0, 1], outputRange: [0, sheetHeight] }) },
              ],
            },
          ]}
          {...panResponder.panHandlers}
          onLayout={(e) => setSheetHeight(e.nativeEvent.layout.height)}
        >
          {/* Drag handle */}
          <View style={styles.sheetHandleArea}>
            <PressableScale style={styles.sheetHandle} onPress={dismissSheet} hitSlop={{ top: 10, bottom: 10, left: 32, right: 32 }}>
              <View style={styles.sheetHandleBar} />
            </PressableScale>
          </View>

          <View style={styles.sheetContent}>
            {/* Header: Photo + Title/Category + Priority */}
            <View style={styles.sheetHeader}>
              <View style={styles.sheetThumb}>
                {selectedIssue.photoUrl && !sheetPhotoFailed ? (
                  <View style={styles.sheetThumbImgWrap}>
                    <Image
                      source={{ uri: resolveMediaUrl(selectedIssue.photoUrl) }}
                      style={styles.sheetThumbImg}
                      onError={() => setSheetPhotoFailed(true)}
                    />
                    <ActivityIndicator size="small" color={COLORS.primary} style={styles.sheetThumbLoading} pointerEvents="none" />
                    {Array.isArray(selectedIssue.media) && selectedIssue.media.some((m) => m && m.type === 'video') && (
                      <View style={styles.sheetVideoBadge}>
                        <Icon name="play_arrow" size={16} color={COLORS.onPrimary} />
                      </View>
                    )}
                  </View>
                ) : (
                  <Icon name="construction" size={28} color={sheetPhotoFailed ? COLORS.outlineVariant : COLORS.onSurfaceVariant} />
                )}
              </View>

              <View style={styles.sheetHeaderBody}>
                <View style={styles.sheetTitleRow}>
                  <Text style={styles.sheetTitle} numberOfLines={2}>{selectedIssue.title}</Text>
                  {sheetPriority && sheetPriorityLabel ? (
                    <View style={[styles.priorityPill, { backgroundColor: sheetPriority.bg, borderColor: sheetPriority.border }]}>
                      <Text style={[styles.priorityPillText, { color: sheetPriority.text }]}>{sheetPriorityLabel}</Text>
                    </View>
                  ) : null}
                </View>
                {selectedIssue.category ? (
                  <Text style={styles.sheetCategory} numberOfLines={1}>{categoryLabel(t, selectedIssue.category)}</Text>
                ) : null}
              </View>
            </View>

            {/* Status + Confirmation pills */}
            <View style={styles.sheetPillRow}>
              <StatusBadge status={selectedIssue.status} />
              {sheetConfirms > 0 && (
                <View style={styles.confirmPill}>
                  <Text style={styles.confirmPillIcon}>✓</Text>
                  <Text style={styles.confirmPillText}>
                    {sheetConfirms} {t('feed.confirmations')}
                  </Text>
                </View>
              )}
            </View>

            {/* Metadata: distance + timestamp */}
            <View style={styles.sheetMeta}>
              {sheetDist ? (
                <View style={styles.sheetMetaItem}>
                  <Icon name="distance" size={14} color={COLORS.outline} />
                  <Text style={styles.sheetMetaText}>{t('map.distanceAway', { distance: sheetDist })}</Text>
                </View>
              ) : null}
              {sheetDist && sheetTimeAgo ? (
                <Text style={styles.sheetMetaDot}>·</Text>
              ) : null}
              {sheetTimeAgo ? (
                <View style={styles.sheetMetaItem}>
                  <Icon name="schedule" size={14} color={COLORS.outline} />
                  <Text style={styles.sheetMetaText}>{sheetTimeAgo}</Text>
                </View>
              ) : null}
            </View>

            {/* Location */}
            {selectedIssue.locationName ? (
              <View style={styles.sheetLocationRow}>
                <Icon name="location_on" size={15} color={COLORS.primary} />
                <Text style={styles.sheetLocationText} numberOfLines={1}>{selectedIssue.locationName}</Text>
              </View>
            ) : null}

            {/* Divider */}
            <View style={styles.sheetDivider} />

            {/* Description */}
            {selectedIssue.description ? (
              <View style={styles.sheetDescWrap}>
                <Text
                  style={styles.sheetDesc}
                  numberOfLines={3}
                  onTextLayout={(e) => setDescTruncated(e.nativeEvent.lines.length >= 3)}
                >
                  {selectedIssue.description}
                </Text>
                {descTruncated && (
                  <PressableScale
                    style={styles.sheetReadMore}
                    onPress={() => {
                      dismissSheet();
                      onSelectIssue(selectedIssue);
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                    scaleTo={0.97}
                  >
                    <Text style={styles.sheetReadMoreText}>{t('map.readMore')}</Text>
                  </PressableScale>
                )}
              </View>
            ) : null}

            {/* Actions */}
            <View style={styles.sheetActions}>
              <PressableScale
                style={styles.viewDetailsWrap}
                onPress={() => {
                  dismissSheet();
                  onSelectIssue(selectedIssue);
                }}
                scaleTo={0.97}
              >
                <View style={styles.viewDetailsBtn}>
                  <Icon name="group" size={20} color={COLORS.onPrimary} />
                  <Text style={styles.viewDetailsBtnText}>{t('map.viewDetails')}</Text>
                </View>
              </PressableScale>
              <PressableScale
                style={styles.directionsWrap}
                onPress={openDirections}
                scaleTo={0.9}
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              >
                <View style={styles.directionsBtn}>
                  <Icon name="directions" size={20} color={COLORS.primary} />
                </View>
              </PressableScale>
            </View>
          </View>
        </Animated.View>
      )}

      {/* Filter picker (status / priority / category) */}
      <OptionPicker
        visible={Boolean(picker)}
        title={picker?.title || ''}
        options={(picker?.options || []).map((o) => o.label)}
        selected={pickerSelectedLabel}
        onSelect={handlePickerSelect}
        onClose={closePicker}
        emptyText={t('map.noMatch')}
      />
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

  // Teardrop pins
  marker: { position: 'absolute', zIndex: 20 },
  pinWrap: { width: 44, height: 52, alignItems: 'center', justifyContent: 'flex-start' },
  pinPulse: { position: 'absolute', top: -2, left: 2, width: 40, height: 40, borderRadius: 20, borderWidth: 3 },
  pinStem: { width: 12, height: 12, borderRadius: 3, transform: [{ rotate: '45deg' }], marginTop: 33 },
  pinCircle: {
    position: 'absolute',
    top: 0,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 4,
  },
  pinCircleActive: { borderColor: '#ffffff', borderWidth: 3, elevation: 8 },
  pinBadge: { position: 'absolute', bottom: -2, right: -2, minWidth: 15, height: 15, borderRadius: 8, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#ffffff' },
  pinBadgeText: { color: '#ffffff', fontSize: 8, fontWeight: '800', lineHeight: 11 },

  // Search + filter rail (floating controls)
  topControls: { position: 'absolute', top: 12, left: 12, right: 12, zIndex: 40, gap: 10 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { ...FONTS.bodyMd, color: COLORS.onSurface, flex: 1, paddingVertical: 0 },
  searchClear: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surfaceContainer },
  rail: { flexDirection: 'row' },
  railContent: { gap: 8, paddingRight: 4 },
  railChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    ...SHADOWS.card,
    maxWidth: 220,
  },
  railChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  railChipText: { ...FONTS.labelMd, color: COLORS.onSurface, flexShrink: 1 },
  railChipTextActive: { color: COLORS.onPrimary },
  railChipClear: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, paddingHorizontal: 10, paddingVertical: 8, borderRadius: RADIUS.full, ...SHADOWS.card },
  railChipClearText: { ...FONTS.labelMd, color: COLORS.onSurfaceVariant },

  // Empty state
  emptyOverlay: { position: 'absolute', top: 148, left: 32, right: 32, zIndex: 25, alignItems: 'center', gap: 8, backgroundColor: COLORS.surfaceContainerLowest + 'F2', borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 20, ...SHADOWS.card },
  emptyTitle: { ...FONTS.headlineSm, color: COLORS.onSurface, textAlign: 'center' },
  emptyAction: { marginTop: 4, backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADIUS.lg, flexDirection: 'row', alignItems: 'center', gap: 6 },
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
  smallChip: { position: 'absolute', top: 126, alignSelf: 'center', zIndex: 30, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.outlineVariant, paddingHorizontal: 12, paddingVertical: 6, ...SHADOWS.card },
  smallChipText: { ...FONTS.labelMd, color: COLORS.onSurface },

  // Zoom + My Location
  zoomControls: { position: 'absolute', right: 16, bottom: 24, gap: 10, zIndex: 20 },
  zoomCard: { backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: RADIUS.xl, overflow: 'hidden', ...SHADOWS.card },
  zoomBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  zoomDivider: { height: 1, backgroundColor: COLORS.outlineVariant },
  zoomBtnPrimary: { backgroundColor: COLORS.primary, borderColor: COLORS.primary, borderRadius: RADIUS.full, borderWidth: 1 },
  zoomBtnActive: { borderColor: COLORS.secondary, borderWidth: 2 },

  // Bottom Sheet — Issue Preview
  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 50,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    ...SHADOWS.nav,
  },
  sheetHandleArea: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  sheetHandle: {
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 32,
  },
  sheetHandleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.outlineVariant,
  },
  sheetContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },

  // Header: Photo + Title/Category + Priority
  sheetHeader: {
    flexDirection: 'row',
    gap: 12,
  },
  sheetThumb: {
    width: 92,
    height: 92,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.surfaceContainer,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetThumbImgWrap: { width: '100%', height: '100%' },
  sheetThumbImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  sheetThumbLoading: { position: 'absolute', top: '50%', left: '50%', marginTop: -10, marginLeft: -10 },
  sheetVideoBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -14,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.75)',
  },
  sheetHeaderBody: {
    flex: 1,
    justifyContent: 'center',
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  sheetTitle: {
    flex: 1,
    ...FONTS.headlineSm,
    color: COLORS.onSurface,
    lineHeight: 24,
  },
  sheetCategory: {
    ...FONTS.bodyMd,
    color: COLORS.onSurfaceVariant,
    marginTop: 2,
  },
  priorityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    marginTop: 2,
  },
  priorityPillText: {
    ...FONTS.labelSm,
    fontWeight: '700',
    textTransform: 'uppercase',
  },

  // Status + Confirmation pills
  sheetPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  confirmPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  confirmPillIcon: {
    fontSize: 12,
    color: COLORS.success,
    fontWeight: '700',
  },
  confirmPillText: {
    ...FONTS.labelMd,
    color: COLORS.success,
    fontWeight: '700',
  },

  // Metadata row
  sheetMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  sheetMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sheetMetaText: {
    ...FONTS.labelMd,
    color: COLORS.outline,
  },
  sheetMetaDot: {
    ...FONTS.labelMd,
    color: COLORS.outline,
    marginHorizontal: 2,
  },

  // Location row
  sheetLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  sheetLocationText: {
    ...FONTS.bodyMd,
    color: COLORS.onSurface,
    flex: 1,
  },

  // Divider
  sheetDivider: {
    height: 1,
    backgroundColor: COLORS.outlineVariant + '60',
    marginTop: 12,
  },

  // Description
  sheetDescWrap: {
    marginTop: 12,
  },
  sheetDesc: {
    ...FONTS.bodyMd,
    color: COLORS.onSurfaceVariant,
    lineHeight: 21,
  },
  sheetReadMore: {
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  sheetReadMoreText: {
    ...FONTS.labelMd,
    color: COLORS.primary,
    fontWeight: '700',
  },

  // Action buttons
  sheetActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  viewDetailsWrap: {
    flex: 1,
  },
  viewDetailsBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  viewDetailsBtnText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: COLORS.onPrimary,
  },
  directionsWrap: {
    width: 50,
    height: 50,
  },
  directionsBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: COLORS.outlineVariant,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceContainerLow,
  },
});