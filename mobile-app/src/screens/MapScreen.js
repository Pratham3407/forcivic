import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { View, Text, Pressable, TouchableOpacity, ScrollView, Image, ActivityIndicator, StyleSheet, Platform, Animated, Easing, PanResponder, Dimensions, Linking } from 'react-native';
import { SHADOWS } from '../theme/colors';
import { useThemeColors } from '../theme/ThemeProvider';
import { resolveMediaUrl } from '../services/api';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import Input from '../components/ui/Input';
import IconButton from '../components/ui/IconButton';
import Button from '../components/ui/Button';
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
import { ChevronDown, CircleCheck, Funnel, Info, Locate, Minus, Navigation, Play, Plus, Search, X } from '../components/icons/lucide';
import { cx } from '../utils/cx';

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
// MapScreen is the one screen whose surfaces could not move onto className:
// its overlays are absolutely positioned with an explicit z-index stack on top
// of react-native-maps, which is fragile on Android and worth keeping literal
// and reviewable. So the geometry stays in StyleSheet and only the colour is
// bridged onto the semantic tokens.
//
// This bridge is also a real bug fix. The screen used to read every colour from
// the legacy light-only COLORS table, so it ignored dark mode entirely and kept
// rendering the old blue primary.
function useMapColors() {
  const t = useThemeColors();
  return useMemo(
    () => ({
      primary: t.primary,
      onPrimary: t['primary-content'],
      surface: t['base-100'],
      surfaceMuted: t['base-200'],
      surfaceStrong: t['base-300'],
      onSurface: t['base-content'],
      onSurfaceVariant: t.muted,
      outline: t.muted,
      outlineVariant: t['base-300'],
      success: t.success,
      warning: t.warning,
      // Pins and the user dot draw a white ring; that stays literal.
      onFixed: '#ffffff',
    }),
    [t]
  );
}

function IssuePin({ levelKey, isActive }) {
  const pin = PIN_VISUALS[levelKey] || PIN_VISUALS.low;
  const pulse = useRef(new Animated.Value(0)).current;
  const c = useMapColors();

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
          isActive && { borderColor: c.onFixed },
        ]}
      >
        <Icon name={PRIORITY_MARKER_ICONS[levelKey]} size={17} color={pin.fg} />
        <View style={[styles.pinBadge, { backgroundColor: pin.ring, borderColor: c.onFixed }]}>
          <Text style={[styles.pinBadgeText, { color: c.onFixed }]}>{priorityBadgeText(levelKey)}</Text>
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

  const tone = useMapColors();

  return (
    <View
      style={[styles.mapBg, { backgroundColor: tone.surfaceMuted }]}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      <View style={styles.mapGrid}>
        {/* Tap any empty map area to close the issue preview; markers sit on top */}
        <Pressable onPress={onBackgroundPress} style={StyleSheet.absoluteFill} />
        {Array.from({ length: 8 }).map((_, i) => (
          <View
            key={`h${i}`}
            style={[styles.gridLineH, { top: `${(i + 1) * 12}%`, backgroundColor: `${tone.outlineVariant}40` }]}
          />
        ))}
        {Array.from({ length: 6 }).map((_, i) => (
          <View
            key={`v${i}`}
            style={[styles.gridLineV, { left: `${(i + 1) * 16}%`, backgroundColor: `${tone.outlineVariant}40` }]}
          />
        ))}

        {/* User location marker — single, centered while following */}
        {center && (
          <View style={styles.userDotWrap}>
            <View style={[styles.userDotPulse, { backgroundColor: `${tone.primary}25` }]} />
            <View
              style={[
                styles.userDot,
                { backgroundColor: tone.primary, borderColor: tone.onFixed },
              ]}
            />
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

  const c = useMapColors();

  return (
    <View className="flex-1 bg-base-200" style={{ zIndex: 0 }}>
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

        {/* Search + filter chip rail (floating over the map).
            z-index 40 keeps the rail above the markers (20), the empty overlay
            (25) and the location card (30). */}
        <View className="absolute left-3 right-3 top-3 gap-2.5" style={{ zIndex: 40 }}>
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder={t('home.searchPlaceholder')}
            accessibilityLabel={t('home.searchPlaceholder')}
            returnKeyType="search"
            left={<Search size={18} color={c.outline} />}
            right={
              search.length > 0 ? (
                <IconButton
                  icon={X}
                  accessibilityLabel={t('common.close')}
                  onPress={() => setSearch('')}
                  size={18}
                  className="-mr-2"
                />
              ) : null
            }
          />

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
                  className={cx(
                    'max-w-[220px] flex-row items-center gap-1.5 rounded-full border border-base-300 bg-base-100 px-3 py-2',
                    active && 'border-primary bg-primary'
                  )}
                  onPress={() => openPicker(group)}
                  scaleTo={0.94}
                  accessibilityRole="button"
                  accessibilityLabel={`${group.label}: ${valueLabel}`}
                  accessibilityState={{ expanded: false }}
                >
                  <Funnel size={15} color={active ? c.onPrimary : c.primary} />
                  <Text
                    className={cx('shrink text-label', active ? 'text-primary-content' : 'text-base-content')}
                    numberOfLines={1}
                  >
                    {active ? `${group.label}: ${valueLabel}` : group.label}
                  </Text>
                  <ChevronDown size={16} color={active ? c.onPrimary : c.onSurfaceVariant} />
                </PressableScale>
              );
            })}
            {hasActiveFilters && (
              <PressableScale
                className="flex-row items-center gap-1 rounded-full border border-base-300 bg-base-100 px-2.5 py-2"
                onPress={clearFilters}
                scaleTo={0.94}
                accessibilityRole="button"
                accessibilityLabel={t('map.clear')}
              >
                <X size={15} color={c.onSurfaceVariant} />
                <Text className="text-label text-muted">{t('map.clear')}</Text>
              </PressableScale>
            )}
          </ScrollView>
        </View>

        {/* Empty states — no stale markers, a clear message instead */}
        {(noIssuesAtAll || noIssuesAfterFilter) && (
          <View
            className="absolute left-8 right-8 top-[148px] items-center gap-2 rounded-box border border-base-300 bg-base-100/95 p-5"
            style={[{ zIndex: 25 }, SHADOWS.card]}
          >
            <Icon name="map" size={34} color={c.outline} />
            <Text className="text-title text-center text-base-content">
              {noIssuesAfterFilter ? t('map.noMatch') : t('home.noIssues')}
            </Text>
            {noIssuesAfterFilter && (
              <Button
                variant="filled"
                size="sm"
                onPress={clearFilters}
                iconLeft={X}
                label={t('map.clear')}
                className="mt-1"
              />
            )}
          </View>
        )}

        {/* Location status card / chips */}
        {blockingCard ? (
          <View
            className="absolute left-4 right-4 top-[120px] flex-row items-center gap-3 rounded-box border border-base-300 bg-base-100 p-3.5"
            style={{ zIndex: 30 }}
          >
            <View className="h-10 w-10 items-center justify-center rounded-full bg-base-300">
              <Icon name={blockingCard.icon} size={22} color={c.onSurfaceVariant} />
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="text-label text-base-content">{blockingCard.title}</Text>
              <Text className="text-label leading-4 text-muted">{blockingCard.message}</Text>
            </View>
            <View className="gap-1.5">
              {blockingCard.actions.map((action) => (
                <Button
                  key={action.label}
                  variant={action.primary ? 'filled' : 'outline'}
                  size="sm"
                  onPress={action.onPress}
                  label={action.label}
                />
              ))}
            </View>
          </View>
        ) : (
          <>
            {showLocatingChip && (
              <View
                className="absolute top-[126px] flex-row items-center gap-1.5 self-center rounded-full border border-base-300 bg-base-100 px-3 py-1.5"
                style={[{ zIndex: 30 }, SHADOWS.card]}
              >
                <Locate size={14} color={c.primary} />
                <Text className="text-label text-base-content">{t('home.detectingLocation')}</Text>
              </View>
            )}
            {showPincodeUnavailableChip && (
              <View
                className="absolute top-[126px] flex-row items-center gap-1.5 self-center rounded-full border border-base-300 bg-base-100 px-3 py-1.5"
                style={[{ zIndex: 30 }, SHADOWS.card]}
              >
                <Info size={14} color={c.warning} />
                <Text className="text-label text-base-content">{t('map.pincodeUnavailable')}</Text>
              </View>
            )}
          </>
        )}

        {/* Zoom + My Location controls */}
        <View className="absolute bottom-6 right-4 gap-2.5" style={{ zIndex: 20 }}>
          <View
            className="overflow-hidden rounded-box border border-base-300 bg-base-100"
            style={SHADOWS.card}
          >
            <IconButton
              icon={Plus}
              accessibilityLabel={t('map.zoomIn')}
              onPress={() => zoomBy(0.5)}
              className="h-12 w-12 rounded-none"
              size={22}
            />
            <View className="h-px bg-base-300" />
            <IconButton
              icon={Minus}
              accessibilityLabel={t('map.zoomOut')}
              onPress={() => zoomBy(2)}
              className="h-12 w-12 rounded-none"
              size={22}
            />
          </View>
          <IconButton
            icon={Locate}
            accessibilityLabel={t('map.myLocation')}
            onPress={handleMyLocation}
            className={cx('h-12 w-12 rounded-full border bg-primary', following && 'border-secondary border-2')}
            tint="primary-content"
            size={22}
          />
        </View>
      </View>

      {/* Bottom Sheet — Issue Preview. z-index 50 sits above every other overlay. */}
      {sheetOpen && selectedIssue && (
        <Animated.View
          className="absolute bottom-0 left-0 right-0 rounded-t-sheet bg-base-100"
          style={[
            { zIndex: 50 },
            SHADOWS.nav,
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
          <View className="items-center pb-1 pt-2.5">
            <PressableScale
              className="px-8 py-1.5"
              onPress={dismissSheet}
              hitSlop={{ top: 10, bottom: 10, left: 32, right: 32 }}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <View className="h-1 w-10 rounded-full bg-base-300" />
            </PressableScale>
          </View>

          <View className="px-4 pb-5">
            {/* Header: Photo + Title/Category + Priority */}
            <View className="flex-row gap-3">
              <View className="h-[92px] w-[92px] items-center justify-center overflow-hidden rounded-field bg-base-200">
                {selectedIssue.photoUrl && !sheetPhotoFailed ? (
                  <View style={styles.sheetThumbImgWrap}>
                    <Image
                      source={{ uri: resolveMediaUrl(selectedIssue.photoUrl) }}
                      style={styles.sheetThumbImg}
                      onError={() => setSheetPhotoFailed(true)}
                    />
                    <ActivityIndicator size="small" color={c.primary} style={styles.sheetThumbLoading} pointerEvents="none" />
                    {Array.isArray(selectedIssue.media) && selectedIssue.media.some((m) => m && m.type === 'video') && (
                      <View style={styles.sheetVideoBadge}>
                        <Play size={16} color={c.onPrimary} />
                      </View>
                    )}
                  </View>
                ) : (
                  <Icon name="construction" size={28} color={sheetPhotoFailed ? c.outlineVariant : c.onSurfaceVariant} />
                )}
              </View>

              <View className="flex-1 justify-center">
                <View className="flex-row items-start gap-2">
                  <Text className="flex-1 text-title leading-6 text-base-content" numberOfLines={2}>
                    {selectedIssue.title}
                  </Text>
                  {sheetPriority && sheetPriorityLabel ? (
                    <View
                      className="mt-0.5 flex-row items-center rounded-full border px-2 py-0.5"
                      style={{ backgroundColor: sheetPriority.bg, borderColor: sheetPriority.border }}
                    >
                      <Text className="text-label font-bold uppercase" style={{ color: sheetPriority.text }}>
                        {sheetPriorityLabel}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {selectedIssue.category ? (
                  <Text className="mt-0.5 text-body text-muted" numberOfLines={1}>
                    {categoryLabel(t, selectedIssue.category)}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Status + Confirmation pills */}
            <View className="mt-3 flex-row flex-wrap items-center gap-2">
              <StatusBadge status={selectedIssue.status} />
              {sheetConfirms > 0 && (
                <View className="flex-row items-center gap-1 rounded-full bg-success-container px-2.5 py-1">
                  <CircleCheck size={12} color={c.success} />
                  <Text className="text-label font-bold text-success">
                    {sheetConfirms} {t('feed.confirmations')}
                  </Text>
                </View>
              )}
            </View>

            {/* Metadata: distance + timestamp */}
            <View className="mt-3 flex-row flex-wrap items-center gap-1.5">
              {sheetDist ? (
                <View className="flex-row items-center gap-1">
                  <Icon name="distance" size={14} color={c.outline} />
                  <Text className="text-label text-muted">{t('map.distanceAway', { distance: sheetDist })}</Text>
                </View>
              ) : null}
              {sheetDist && sheetTimeAgo ? <Text className="text-label text-muted">·</Text> : null}
              {sheetTimeAgo ? (
                <View className="flex-row items-center gap-1">
                  <Icon name="schedule" size={14} color={c.outline} />
                  <Text className="text-label text-muted">{sheetTimeAgo}</Text>
                </View>
              ) : null}
            </View>

            {/* Location */}
            {selectedIssue.locationName ? (
              <View className="mt-2 flex-row items-center gap-1.5">
                <Icon name="location_on" size={15} color={c.primary} />
                <Text className="flex-1 text-body text-base-content" numberOfLines={1}>
                  {selectedIssue.locationName}
                </Text>
              </View>
            ) : null}

            {/* Divider */}
            <View className="mt-3 h-px bg-base-300/70" />

            {/* Description */}
            {selectedIssue.description ? (
              <View className="mt-3">
                <Text
                  className="text-body leading-[21px] text-muted"
                  numberOfLines={3}
                  onTextLayout={(e) => setDescTruncated(e.nativeEvent.lines.length >= 3)}
                >
                  {selectedIssue.description}
                </Text>
                {descTruncated && (
                  <PressableScale
                    className="mt-1 self-start"
                    onPress={() => {
                      dismissSheet();
                      onSelectIssue(selectedIssue);
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                    scaleTo={0.97}
                    accessibilityRole="button"
                  >
                    <Text className="text-label font-bold text-primary">{t('map.readMore')}</Text>
                  </PressableScale>
                )}
              </View>
            ) : null}

            {/* Actions */}
            <View className="mt-4 flex-row gap-2.5">
              <PressableScale
                className="flex-1"
                onPress={() => {
                  dismissSheet();
                  onSelectIssue(selectedIssue);
                }}
                scaleTo={0.97}
              >
                <View className="h-[50px] flex-row items-center justify-center gap-2.5 rounded-field bg-primary px-6">
                  <Icon name="group" size={20} color={c.onPrimary} />
                  <Text className="text-body-medium text-primary-content">{t('map.viewDetails')}</Text>
                </View>
              </PressableScale>
              <IconButton
                icon={Navigation}
                accessibilityLabel={t('map.directions')}
                onPress={openDirections}
                className="h-[50px] w-[50px] rounded-field border-[1.5px] border-base-300 bg-base-200"
                tint="primary"
                size={20}
              />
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

/**
 * Geometry only.
 *
 * Everything with a colour moved onto the semantic token layer (className) or
 * onto `useMapColors()` for the few APIs that need a real value -- SVG strokes,
 * shadows, alpha variants. What stays here is the absolute positioning and the
 * z-index stack that has to sit on top of react-native-maps, because that
 * layering is fragile on Android and is easier to trust when it is literal.
 */
const styles = StyleSheet.create({
  // Map
  mapContainer: { flex: 1, position: 'relative' },
  nativeMap: { flex: 1 },
  mapBg: { flex: 1 },
  mapGrid: { flex: 1, position: 'relative' },
  gridLineH: { position: 'absolute', left: 0, right: 0, height: 1 },
  gridLineV: { position: 'absolute', top: 0, bottom: 0, width: 1 },

  // User location dot (canvas fallback)
  userDotWrap: { position: 'absolute', top: '50%', left: '50%', width: 44, height: 44, marginLeft: -22, marginTop: -22, alignItems: 'center', justifyContent: 'center', zIndex: 30 },
  userDotPulse: { position: 'absolute', width: 44, height: 44, borderRadius: 22 },
  userDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 3 },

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
  pinCircleActive: { borderWidth: 3, elevation: 8 },
  pinBadge: { position: 'absolute', bottom: -2, right: -2, minWidth: 15, height: 15, borderRadius: 8, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  pinBadgeText: { fontSize: 8, fontWeight: '800', lineHeight: 11 },

  // Search + filter rail
  railContent: { gap: 8, paddingRight: 4 },

  // Sheet media helpers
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
});