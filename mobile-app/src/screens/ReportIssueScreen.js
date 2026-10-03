import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, Switch, Image, Alert, ActivityIndicator, Animated, Platform, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { getThumbnailAsync } from 'expo-video-thumbnails';
import MapView from '../components/MapViewShim';
import { COLORS as colors } from '../constants/colors';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { CATEGORIES, calculatePriorityScore, MEDIA_LIMITS, POINTS } from '../shared/constants';
import { isValidDescription, isValidLocationName, isValidPincode } from '../utils/validation';
import { findDuplicateIssues } from '../utils/duplicateDetection';
import { api } from '../services/api';
import { resolveTypedLocation, GEOCODE_DEBOUNCE_MS } from '../services/geocode';
import { useI18n } from '../i18n/LanguageContext';
import { categoryLabel } from '../i18n';
import { localizedTimeAgo } from '../utils/feedUtils';
import { compressImage, isVideoAsset, toMediaEntry, getBase64ForAi } from '../utils/mediaUtils';
import {
  MAX_VIDEO_SECONDS,
  MAX_VIDEO_SIZE_BYTES,
  cameraOptions,
  libraryOptions,
} from '../utils/imagePicker';

const MAX_MEDIA = MEDIA_LIMITS?.MAX_FILES || 6;
const TOTAL_STEPS = 5;
const IS_WEB = Platform.OS === 'web';

// Local (pre-upload) video preview: generates a real frame thumbnail from the
// picked video file via expo-video-thumbnails, so the tile is never a generic
// placeholder. Falls back to a videocam tile on failure.
function LocalVideoThumb({ uri, fallbackIcon = 'video_library' }) {
  const styles = useMemo(() => createStyles(colors), []);
  const [thumb, setThumb] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    setThumb(null);
    setFailed(false);
    if (!uri) {
      setFailed(true);
      return undefined;
    }
    getThumbnailAsync(uri, { time: 0, quality: 0.6 })
      .then((res) => {
        if (mounted && res && res.uri) setThumb(res.uri);
        else if (mounted) setFailed(true);
      })
      .catch(() => {
        if (mounted) setFailed(true);
      });
    return () => {
      mounted = false;
    };
  }, [uri]);

  if (thumb) {
    return <Image source={{ uri: thumb }} style={styles.mediaImage} resizeMode="cover" />;
  }
  if (failed) {
    return (
      <View style={styles.videoTile}>
        <Icon name={fallbackIcon} size={26} color={colors.primary} />
      </View>
    );
  }
  return (
    <View style={styles.videoTile}>
      <ActivityIndicator size="small" color={colors.primary} />
    </View>
  );
}

const formatDistance = (meters) =>
  meters >= 1000 ? `~${(meters / 1000).toFixed(1)} km` : `~${meters} m`;

// Slow pulsing glow for the "AI is scanning" header on the duplicate step.
function PulseRing({ children }) {
  const anim = useRef(new Animated.Value(0.7)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0.7, duration: 900, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [anim]);
  return <Animated.View style={{ opacity: anim }}>{children}</Animated.View>;
}

// Zoom-in check/thumb badge shown on the submitted/joined success screens.
function SuccessBadge({ icon, color }) {
  const styles = useMemo(() => createStyles(colors), []);
  const badgeColor = color || colors.primary;
  const scale = useRef(new Animated.Value(0.4)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 4, tension: 24, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }),
    ]).start();
  }, [scale, opacity]);
  return (
    <Animated.View style={[styles.successBadge, { backgroundColor: badgeColor, opacity, transform: [{ scale }] }]}>
      <Icon name={icon} size={34} color={colors['primary-content']} />
    </Animated.View>
  );
}

export default function ReportIssueScreen({
  existingIssues = [],
  userName = '',
  defaultPincode = '',
  coordinates = null,
  locationStatus = 'idle',
  locationError = null,
  onDetectLocation = null,
  onSubmitReport,
  onUpvoteIssue = null,
  onCancel,
  onDone,
  onViewIssue = null,
  aiCategorySuggestion = null,
}) {
  const { t } = useI18n();
  const styles = useMemo(() => createStyles(colors), []);

  const [step, setStep] = useState(1); // 1: Evidence, 2: Category, 3: Location & Details, 4: Duplicate Check, 5: Review
  const [category, setCategory] = useState(null);
  const [description, setDescription] = useState('');
  const [isSafetyHazard, setIsSafetyHazard] = useState(false);
  const [media, setMedia] = useState([]); // picked assets { uri, fileName, mimeType, type }
  const [locationName, setLocationName] = useState('');
  const [pincode, setPincode] = useState(defaultPincode);
  const [errors, setErrors] = useState({});
  const [duplicates, setDuplicates] = useState([]);
  const [joiningId, setJoiningId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadDone, setUploadDone] = useState(0);
  const [uploadTotal, setUploadTotal] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null); // null | { type: 'submitted', issue } | { type: 'joined', issue }
  const addressAttempted = useRef(false);

  // AI Category Suggestion state (Task 4)
  const [aiSuggestion, setAiSuggestion] = useState(() => {
    if (!aiCategorySuggestion) return null;
    if (typeof aiCategorySuggestion === 'string') {
      return { category: aiCategorySuggestion, confidence: 1.0 };
    }
    return aiCategorySuggestion;
  });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiDismissed, setAiDismissed] = useState(false);
  const [aiEvaluated, setAiEvaluated] = useState(Boolean(aiCategorySuggestion));
  // A selection, not its URI, identifies an AI run. This deliberately changes
  // when a citizen picks the same file again and lets obsolete requests be
  // ignored after a replacement.
  const aiRequestVersionRef = useRef(0);

  useEffect(() => {
    return () => {
      // Do not let an in-flight request update a cancelled report flow.
      aiRequestVersionRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (aiCategorySuggestion) {
      if (typeof aiCategorySuggestion === 'string') {
        setAiSuggestion({ category: aiCategorySuggestion, confidence: 1.0 });
      } else {
        setAiSuggestion(aiCategorySuggestion);
      }
      setAiEvaluated(true);
    }
  }, [aiCategorySuggestion]);

  // D1: ONE authoritative coordinate pair for the report. GPS seeds it, but a
  // typed/edited address or pincode is forward-geocoded and OVERWRITES it — the
  // submit payload always sends this resolved point, never the raw GPS capture.
  const [resolvedCoords, setResolvedCoords] = useState(coordinates);
  const [geoResolving, setGeoResolving] = useState(false);
  const [geoResolveError, setGeoResolveError] = useState('');
  const coordsLockedRef = useRef(false);
  const geoSeqRef = useRef(0);
  const geoDebounceRef = useRef(null);

  const clearError = (key) => setErrors((prev) => ({ ...prev, [key]: undefined }));

  const gpsStatusTitle = coordinates
    ? t('report.locationStatusDetected')
    : locationStatus === 'requesting'
    ? t('report.locationStatusRequesting')
    : locationStatus === 'services_disabled'
    ? t('report.locationStatusDisabled')
    : locationStatus === 'denied' || locationStatus === 'permanently_denied'
    ? t('report.locationStatusDenied')
    : locationStatus === 'error'
    ? t('report.locationStatusError')
    : t('report.locationStatusDetect');

  const gpsStatusMessage = coordinates
    ? t('report.locationGeotag')
    : locationError && locationError.message
    ? locationError.message
    : locationStatus === 'requesting'
    ? t('report.locationStatusRequesting')
    : t('report.locationStatusDetect');

  // Auto-fill the street address + pincode from GPS once, when the user has not
  // typed an address yet. Never stomps on manual input.
  useEffect(() => {
    if (!coordinates || addressAttempted.current || locationName) return;
    addressAttempted.current = true;
    let cancelled = false;
    api
      .reverseGeocode(coordinates.latitude, coordinates.longitude)
      .then((res) => {
        if (cancelled || !res || res.error) return;
        const a = res.address || {};
        const parts = [
          a.road || a.pedestrian || a.footway,
          a.suburb || a.neighbourhood || a.hamlet,
          a.city || a.town || a.village,
          a.state,
        ].filter(Boolean);
        const addr = parts.join(', ');
        if (addr) setLocationName(addr.slice(0, 140));
        if (res.pincode && /^\d{6}$/.test(String(res.pincode))) {
          setPincode((prev) => prev || String(res.pincode));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [coordinates, locationName]);

  // Follow the live GPS fix only until the user has typed a location — a typed
  // address/pincode becomes the report's authoritative coordinate (D1), so a
  // later background GPS refresh must never replace it.
  useEffect(() => {
    if (coordinates && !coordsLockedRef.current) setResolvedCoords(coordinates);
  }, [coordinates]);

  useEffect(() => () => clearTimeout(geoDebounceRef.current), []);

  // Forward-geocode a typed address/pincode and make it the report's location.
  // Never silently keeps a stale coordinate: on failure the resolved point is
  // cleared so submit is blocked until we can pin the user's chosen area.
  const resolveFromText = (text) => {
    const seq = ++geoSeqRef.current;
    const q = String(text || '').trim();
    if (q.length < 3) {
      setGeoResolving(false);
      setResolvedCoords(null);
      setGeoResolveError('');
      return;
    }
    setGeoResolving(true);
    resolveTypedLocation(q)
      .then((r) => {
        if (seq !== geoSeqRef.current) return;
        coordsLockedRef.current = true;
        setResolvedCoords({ latitude: r.latitude, longitude: r.longitude });
        if (r.pincode) setPincode(String(r.pincode));
        setGeoResolveError('');
      })
      .catch((err) => {
        if (seq !== geoSeqRef.current) return;
        coordsLockedRef.current = true;
        setResolvedCoords(null);
        setGeoResolveError(
          err?.code === 'GEOCODE_NOT_FOUND' || err?.code === 'GEOCODE_TOO_SHORT'
            ? t('report.geocodeNotFound')
            : t('report.geocodeFailed'),
        );
      })
      .finally(() => {
        if (seq === geoSeqRef.current) setGeoResolving(false);
      });
  };

  const scheduleResolve = (text) => {
    clearTimeout(geoDebounceRef.current);
    setGeoResolving(true);
    setGeoResolveError('');
    geoDebounceRef.current = setTimeout(() => resolveFromText(text), GEOCODE_DEBOUNCE_MS);
  };

  // Recover a capture whose activity was killed mid-recording (Android). The
  // picker result is delivered on relaunch via getPendingResultAsync, so the
  // wizard no longer silently loses the evidence.
  useEffect(() => {
    if (IS_WEB) return undefined;
    let active = true;
    (async () => {
      try {
        const pending = await ImagePicker.getPendingResultAsync();
        if (active && pending && !pending.canceled && pending.assets && pending.assets.length > 0) {
          await addPickedAssets(pending.assets);
        }
      } catch {}
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const invalidateAiSuggestion = () => {
    aiRequestVersionRef.current += 1;
    setAiSuggestion(null);
    setAiDismissed(false);
    setAiEvaluated(false);
    setAiLoading(false);
  };

  const requestAiSuggestion = (target, descriptionSnapshot) => {
    const requestVersion = ++aiRequestVersionRef.current;
    setAiSuggestion(null);
    setAiDismissed(false);
    setAiEvaluated(false);
    setAiLoading(true);

    (async () => {
      try {
        const aiMediaUrl = await getBase64ForAi(target);
        const res = await api.suggestCategory({
          mediaUrl: aiMediaUrl || target?.uri || target?.url || 'evidence.jpg',
          description: descriptionSnapshot,
        });
        if (requestVersion !== aiRequestVersionRef.current) return;
        setAiSuggestion(res || { category: null, confidence: 0, alternatives: [] });
        setAiEvaluated(true);
      } catch {
        if (requestVersion !== aiRequestVersionRef.current) return;
        // Silent fallback on error/timeout/offline with no user-visible error.
        setAiSuggestion(null);
        setAiEvaluated(false);
      } finally {
        if (requestVersion === aiRequestVersionRef.current) {
          setAiLoading(false);
        }
      }
    })();
  };

  const addPickedAssets = async (assets) => {
    if (!assets || assets.length === 0) return;
    let prepared = [];
    for (const a of assets) {
      if (isVideoAsset(a)) {
        // A 60s 1080p clip can exceed the backend's 50MB cap while still
        // fitting the duration limit — reject it before any upload starts.
        // The server's FILE_TOO_LARGE mapping remains the fallback.
        if (typeof a.fileSize === 'number' && a.fileSize > MAX_VIDEO_SIZE_BYTES) {
          Alert.alert(t('common.error'), t('report.videoTooLarge', { seconds: MAX_VIDEO_SECONDS }));
          continue;
        }
        prepared.push(toMediaEntry(a));
      } else if (IS_WEB) {
        prepared.push(toMediaEntry(a));
      } else {
        const compressed = await compressImage(a.uri, { fileName: a.fileName || 'evidence.jpg' });
        prepared.push(compressed || toMediaEntry(a));
      }
    }
    setMedia((prev) => {
      const remaining = MAX_MEDIA - prev.length;
      if (remaining <= 0) {
        Alert.alert(t('common.error'), t('report.maxFilesReached', { max: MAX_MEDIA }));
        return prev;
      }
      const add = prepared.slice(0, remaining);
      if (prepared.length > remaining) {
        Alert.alert(t('common.error'), t('report.maxFilesReached', { max: MAX_MEDIA }));
      }
      return [...prev, ...add];
    });

    // Start a new run for every accepted picker result. A repeated URI is a
    // new selection and must therefore be analysed again.
    if (prepared.length > 0) requestAiSuggestion(prepared[0], description);
  };

  const promptPermission = (perm, kind) => {
    const title = kind === 'camera' ? t('report.cameraPermissionTitle') : t('report.libraryPermissionTitle');
    const body = kind === 'camera' ? t('report.cameraPermissionDenied') : t('report.libraryPermissionDenied');
    if (perm.canAskAgain) {
      Alert.alert(title, t('report.permissionRequired'));
    } else {
      Alert.alert(title, body, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('report.openSettings'), onPress: () => Linking.openSettings() },
      ]);
    }
  };

  const ensureCameraPermission = async () => {
    if (IS_WEB) return true;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.granted) return true;
    promptPermission(perm, 'camera');
    return false;
  };

  const ensureLibraryPermission = async () => {
    if (IS_WEB) return true;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.granted) return true;
    promptPermission(perm, 'library');
    return false;
  };

  // A picker rejection must never be silent — the pre-fix app swallowed every
  // rejection and rendered all three capture buttons "dead".
  const handlePickerError = (err) => {
    const message =
      err?.code === 'ERR_CAMERA_UNAVAILABLE' || err?.code === 'ERR_CAMERA_CANNOT_BE_OPENED'
        ? t('report.cameraOpenError')
        : err?.message || t('report.mediaActionFailed');
    Alert.alert(t('common.error'), message);
  };

  const pickFromLibrary = async (kind = 'gallery') => {
    const allowed = await ensureLibraryPermission();
    if (!allowed) return;
    try {
      const res = await ImagePicker.launchImageLibraryAsync(
        libraryOptions(kind, { selectionLimit: MAX_MEDIA }),
      );
      if (!res.canceled) await addPickedAssets(res.assets);
    } catch (err) {
      handlePickerError(err);
    }
  };

  const takePhoto = async () => {
    // Browsers have no reliable programmatic camera UI — web pickers can't
    // guarantee a capture source, so fall back to the gallery input.
    if (IS_WEB) {
      await pickFromLibrary('photos');
      return;
    }
    const allowed = await ensureCameraPermission();
    if (!allowed) return;
    try {
      const res = await ImagePicker.launchCameraAsync(cameraOptions('photos'));
      if (!res.canceled) await addPickedAssets(res.assets);
    } catch (err) {
      handlePickerError(err);
    }
  };

  const recordVideo = async () => {
    if (IS_WEB) {
      await pickFromLibrary('videos');
      return;
    }
    const allowed = await ensureCameraPermission();
    if (!allowed) return;
    try {
      const res = await ImagePicker.launchCameraAsync(cameraOptions('videos'));
      if (!res.canceled) await addPickedAssets(res.assets);
    } catch (err) {
      handlePickerError(err);
    }
  };

  const removeMedia = (index) => {
    // Results belong to the evidence selection that produced them. Removing
    // evidence invalidates both that result and any request still in flight.
    invalidateAiSuggestion();
    setMedia((prev) => prev.filter((_, i) => i !== index));
  };

  const handleNextFromLocation = () => {
    const nextErrors = {};
    if (!isValidLocationName(locationName)) nextErrors.locationName = t('report.landmarkError');
    if (!isValidPincode(pincode)) nextErrors.pincode = t('report.pincodeError');
    if (!isValidDescription(description)) nextErrors.description = t('report.descriptionError');
    if (!resolvedCoords) nextErrors.location = t('report.coordinatesRequired');
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const found = findDuplicateIssues(
      { categoryId: category.id, pincode, coordinates: resolvedCoords },
      existingIssues,
    );
    setDuplicates(found);
    setStep(found.length > 0 ? 4 : 5);
  };

  const handleBack = () => {
    if (step === 1) {
      if (onCancel) onCancel();
    } else if (step === 5) {
      setStep(3); // "Edit Details" behaviour from review
    } else {
      setStep(step - 1);
    }
  };

  const handleJoin = async (dup) => {
    const targetId = dup.ticketId || dup._id || dup.id;
    if (!targetId || !onUpvoteIssue) return;
    setJoiningId(targetId);
    try {
      await onUpvoteIssue(targetId, { asDuplicate: true });
      setSuccess({ type: 'joined', issue: dup });
    } catch (err) {
      Alert.alert(t('common.error'), err?.message || t('common.error'));
    } finally {
      setJoiningId(null);
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    let uploadedMedia = [];
    if (media.length > 0) {
      setUploading(true);
      setUploadDone(0);
      setUploadTotal(media.length);
      try {
        const files = media.map((m) => ({
          uri: m.uri,
          name: m.fileName,
          type: m.mimeType,
        }));
        const res = await api.uploadMedia(files);
        uploadedMedia = res?.files || [];
      } catch (err) {
        setUploading(false);
        setSubmitting(false);
        const code = err?.code;
        const message =
          code === 'FILE_TOO_LARGE'
            ? t('report.mediaTooLarge')
            : code === 'INVALID_MEDIA_TYPE'
            ? t('report.mediaInvalidType')
            : err?.message || 'Evidence upload failed.';
        Alert.alert(t('common.error'), message);
        return;
      } finally {
        setUploadDone(media.length);
        setUploading(false);
      }
    }

    const calculatedScore = calculatePriorityScore({
      categorySeverity: category?.severityScore || 3.0,
      upvotes: 1,
      duplicateReports: 1,
      proximitySensitiveSite: false,
      hoursOpen: 0,
      isSafetyHazard,
    });

    const newIssue = {
      category: category.name,
      categoryId: category.id,
      title: `${categoryLabel(t, category.id)} Issue`,
      description: description || '',
      locationName: locationName || '',
      pincode: pincode || '',
      latitude: resolvedCoords ? resolvedCoords.latitude : undefined,
      longitude: resolvedCoords ? resolvedCoords.longitude : undefined,
      media: uploadedMedia,
      status: 'Reported',
      priorityScore: calculatedScore,
      isSafetyHazard: isSafetyHazard,
      department: category.department,
      slaHoursTotal: category.slaHours,
      slaHoursRemaining: category.slaHours,
      reportedAt: new Date().toISOString(),
    };

    try {
      const saved = await onSubmitReport(newIssue);
      setSuccess({ type: 'submitted', issue: saved || newIssue });
    } catch (err) {
      Alert.alert(t('common.error'), err?.message || 'Report failed to save.');
    } finally {
      setSubmitting(false);
    }
  };

  const stepLabel = {
    1: t('report.evidenceStepLabel'),
    2: t('report.categoryStepLabel'),
    3: t('report.locationStepLabel'),
    4: t('report.duplicateStepLabel'),
    5: t('report.reviewStepLabel'),
  }[success ? 5 : step];

  // ---------- Success screens (submitted / joined) ----------
  if (success) {
    const submitted = success.type === 'submitted';
    const issue = success.issue || {};
    const tracking = issue.ticketId || issue._id || issue.id || '';
    return (
      <View style={styles.root}>
        <View style={styles.topHeader}>
          <View style={{ width: 40 }} />
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>{t('report.title')}</Text>
          </View>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => onDone && onDone()} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Icon name="close" size={20} color={colors.muted} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={[styles.successContent, { paddingBottom: 88 }]} showsVerticalScrollIndicator={false}>
          <SuccessBadge icon={submitted ? 'check' : 'thumb_up'} color={submitted ? colors.primary : colors.secondary} />
          <Text style={styles.successTitle}>{submitted ? t('report.submittedTitle') : t('report.joinedTitle')}</Text>
          <Text style={styles.successSub}>
            {submitted ? t('report.submittedSub') : t('report.joinedSub', { points: POINTS.UPVOTE })}
          </Text>
          {tracking ? (
            <View style={styles.trackingCard}>
              <Text style={styles.trackingLabel}>{t('report.trackingId')}</Text>
              <Text style={styles.trackingValue}>#{tracking}</Text>
              <Text style={styles.trackingHint}>{t('report.trackingHint')}</Text>
            </View>
          ) : null}
          <TouchableOpacity style={[styles.fullBtn, styles.successGhost, { backgroundColor: submitted ? colors.primary : colors.secondary }]} onPress={() => onViewIssue && onViewIssue(issue)}>
            <Icon name="location_on" size={16} color={colors['primary-content']} />
            <Text style={styles.nextBtnText}>{t('report.trackProgress')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.fullBtnOutline, styles.successGhost]} onPress={() => onDone && onDone()}>
            <Text style={styles.outlineBtnText}>{t('report.returnHome')}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  // ---------- In-flow header (back / previous + close) ----------
  return (
    <View style={styles.root}>
      <View style={styles.topHeader}>
        {step > 1 ? (
          <TouchableOpacity testID="report-back" style={styles.cancelBtn} onPress={handleBack} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Icon name="arrow_back" size={20} color={colors.muted} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.cancelBtn} onPress={onCancel} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Icon name="close" size={20} color={colors.muted} />
          </TouchableOpacity>
        )}
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>{t('report.title')}</Text>
          <Text style={styles.headerSub}>{t('report.stepOf', { step, total: TOTAL_STEPS })} · {stepLabel}</Text>
        </View>
        {step > 1 ? (
          <TouchableOpacity style={styles.cancelBtn} onPress={onCancel} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Icon name="close" size={20} color={colors.muted} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <View style={styles.progressBarBg}>
        <View style={[styles.progressBarFill, { width: `${((success ? 5 : step) / TOTAL_STEPS) * 100}%` }]} />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 88 }]} showsVerticalScrollIndicator={false}>
        {/* Step 1 — Add Evidence */}
        {step === 1 && (
          <View style={styles.stepContainer}>
            {media.length > 0 && (
              <View style={styles.mediaGrid}>
                {media.map((m, idx) => (
                  <View key={`${m.uri}-${idx}`} style={styles.mediaTile}>
                    {isVideoAsset(m) ? (
                      <View style={styles.videoTileWrap}>
                        <LocalVideoThumb uri={m.uri} />
                        <View style={styles.playBadge} pointerEvents="none">
                          <Icon name="play_arrow" size={16} color={colors['primary-content']} />
                        </View>
                      </View>
                    ) : (
                      <Image source={{ uri: m.uri }} style={styles.mediaImage} resizeMode="cover" />
                    )}
                    <TouchableOpacity testID={`remove-media-${idx}`} style={styles.mediaRemove} onPress={() => removeMedia(idx)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                      <Icon name="close" size={14} color={colors['error-content']} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.viewfinder}>
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />
              <Text style={styles.crosshair}>+</Text>
              <Text style={styles.viewfinderHint}>{t('report.cameraCenterHint')}</Text>
            </View>

            <View style={styles.captureRow}>
              {/* The capture handlers are async; wrapping the call (instead of
                  passing the fn directly) keeps their returned Promise out of
                  RN's responder system — otherwise the returned value combined
                  with the native camera suspending JS mid-press triggers the
                  "synthetic event reused" pooling warnings on resume. */}
              <TouchableOpacity style={styles.captureSide} onPress={() => pickFromLibrary()} activeOpacity={0.7} accessibilityLabel={t('report.chooseFromLibrary')}>
                <Icon name="photo_library" size={22} color={colors.muted} />
                <Text style={styles.captureLabel}>{t('report.chooseFromLibrary')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.shutter} onPress={() => takePhoto()} activeOpacity={0.85} accessibilityLabel={t('report.takePhoto')}>
                <View style={styles.shutterInner} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.captureSide} onPress={() => recordVideo()} activeOpacity={0.7} accessibilityLabel={t('report.takeVideo')}>
                <Icon name="videocam" size={22} color={colors.muted} />
                <Text style={styles.captureLabel}>{t('report.takeVideo')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Step 2 — Select Category */}
        {step === 2 && (
          <View style={styles.stepContainer}>
            {aiLoading && !aiDismissed ? (
              <View style={styles.aiBannerSkeleton} testID="ai-suggestion-loading">
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.aiBannerText}>{t('report.aiDetecting')}</Text>
              </View>
            ) : aiSuggestion &&
              !aiDismissed &&
              aiSuggestion.category &&
              (aiSuggestion.confidence === undefined || aiSuggestion.confidence >= 0.60) ? (
              <View style={styles.aiBanner} testID="ai-suggestion-banner">
                <TouchableOpacity
                  style={styles.aiBannerTouch}
                  onPress={() => {
                    const suggId = aiSuggestion.category || aiSuggestion.categoryId || '';
                    const match = CATEGORIES.find(
                      (c) =>
                        c.id === suggId ||
                        c.name.toLowerCase() === String(suggId).toLowerCase(),
                    );
                    if (match) setCategory(match);
                  }}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('report.aiSuggested', {
                    category: (() => {
                      const suggId = aiSuggestion.category || aiSuggestion.categoryId || '';
                      const match = CATEGORIES.find(
                        (c) =>
                          c.id === suggId ||
                          c.name.toLowerCase() === String(suggId).toLowerCase(),
                      );
                      return match ? categoryLabel(t, match.id) : suggId;
                    })(),
                  })}. ${t('report.aiTapToAccept')}`}
                >
                  <View style={styles.aiBannerIcon}>
                    <Icon name="auto_awesome" size={18} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={styles.aiBannerText}>
                        {t('report.aiSuggested', {
                          category: (() => {
                            const suggId = aiSuggestion.category || aiSuggestion.categoryId || '';
                            const match = CATEGORIES.find(
                              (c) =>
                                c.id === suggId ||
                                c.name.toLowerCase() === String(suggId).toLowerCase(),
                            );
                            return match ? categoryLabel(t, match.id) : suggId;
                          })(),
                        })}
                      </Text>
                      {typeof aiSuggestion.confidence === 'number' && aiSuggestion.confidence > 0 && (
                        <View style={styles.aiConfidenceBadge}>
                          <Text style={styles.aiConfidenceText}>{Math.round(aiSuggestion.confidence * 100)}% match</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.aiBannerSub}>{t('report.aiTapToAccept')}</Text>
                    {Array.isArray(aiSuggestion.alternatives) && aiSuggestion.alternatives.length > 0 && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        <Text style={{ fontSize: 11, color: colors.muted }}>{t('report.aiAlternatives')}</Text>
                        {aiSuggestion.alternatives.map((altItem) => {
                          const altId = typeof altItem === 'string' ? altItem : altItem?.category;
                          const altMatch = CATEGORIES.find(
                            (c) => c.id === altId || c.name.toLowerCase() === String(altId).toLowerCase()
                          );
                          if (!altMatch) return null;
                          return (
                            <TouchableOpacity
                              key={altId}
                              onPress={() => setCategory(altMatch)}
                              style={styles.aiAltChip}
                            >
                              <Text style={styles.aiAltChipText}>
                                {categoryLabel(t, altMatch.id)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.aiDismissBtn}
                  onPress={() => setAiDismissed(true)}
                  accessibilityRole="button"
                  accessibilityLabel={t('report.aiSuggestionDismiss')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Icon name="close" size={16} color={colors.muted} />
                </TouchableOpacity>
              </View>
            ) : !aiDismissed && aiEvaluated && (!aiSuggestion || !aiSuggestion.category || (typeof aiSuggestion.confidence === 'number' && aiSuggestion.confidence < 0.60)) ? (
              <View style={styles.aiNoMatchBanner} testID="ai-no-match-banner">
                <View style={styles.aiBannerIcon}>
                  <Icon name="info" size={18} color={colors.muted} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.aiBannerText, { color: colors['base-content'] }]}>
                    {t('report.aiNoMatchTitle')}
                  </Text>
                  <Text style={styles.aiBannerSub}>
                    {t('report.aiNoMatchSub')}
                  </Text>
                  {Array.isArray(aiSuggestion?.alternatives) && aiSuggestion.alternatives.length > 0 && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                      <Text style={{ fontSize: 11, color: colors.muted }}>{t('report.aiAlternatives')}</Text>
                      {aiSuggestion.alternatives.map((altItem) => {
                        const altId = typeof altItem === 'string' ? altItem : altItem?.category;
                        const altMatch = CATEGORIES.find(
                          (c) => c.id === altId || c.name.toLowerCase() === String(altId).toLowerCase()
                        );
                        if (!altMatch) return null;
                        return (
                          <TouchableOpacity
                            key={altId}
                            onPress={() => setCategory(altMatch)}
                            style={styles.aiAltChip}
                          >
                            <Text style={styles.aiAltChipText}>
                              {categoryLabel(t, altMatch.id)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
                <TouchableOpacity
                  style={styles.aiDismissBtn}
                  onPress={() => setAiDismissed(true)}
                  accessibilityRole="button"
                  accessibilityLabel={t('report.aiSuggestionDismiss')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Icon name="close" size={16} color={colors.muted} />
                </TouchableOpacity>
              </View>
            ) : null}
            <Text style={styles.stepHeading}>{t('report.categoryQuestion')}</Text>
            <Text style={styles.stepSub}>{t('report.categoryRouteSub')}</Text>
            <View style={styles.categoryGrid}>
              {CATEGORIES.map((cat) => {
                const isSelected = category && category.id === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.catTile, isSelected && styles.catTileSelected]}
                    onPress={() => setCategory(cat)}
                    activeOpacity={0.75}
                  >
                    {isSelected && (
                      <View style={styles.catCheck}>
                        <Icon name="check" size={12} color={colors['primary-content']} />
                      </View>
                    )}
                    <Icon name={cat.icon} size={30} color={isSelected ? colors.primary : colors.muted} />
                    <Text style={[styles.catTileLabel, isSelected && styles.catTileLabelSelected]} numberOfLines={2}>
                      {categoryLabel(t, cat.id)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Step 3 — Location & Details */}
        {step === 3 && (
          <View style={styles.stepContainer}>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{t('report.exactLocationTitle')}</Text>
              {(coordinates || resolvedCoords) && !IS_WEB ? (
                <View style={styles.mapPreview}>
                  <MapView
                    key={`${(resolvedCoords || coordinates).latitude}-${(resolvedCoords || coordinates).longitude}`}
                    style={styles.mapCanvas}
                    initialRegion={{
                      latitude: (resolvedCoords || coordinates).latitude,
                      longitude: (resolvedCoords || coordinates).longitude,
                      latitudeDelta: 0.008,
                      longitudeDelta: 0.008,
                    }}
                  />
                  <View style={styles.mapPinWrap} pointerEvents="none">
                    <Icon name="location_on" size={30} color={colors.primary} />
                  </View>
                  <TouchableOpacity
                    style={styles.mapRecenter}
                    onPress={() => {
                      coordsLockedRef.current = false;
                      if (coordinates) {
                        setResolvedCoords(coordinates);
                        setGeoResolveError('');
                      }
                      if (onDetectLocation) onDetectLocation();
                    }}
                    activeOpacity={0.8}
                  >
                    <Icon name="my_location" size={18} color={colors.primary} />
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.mapEmpty}>
                  <Icon name="maps_ar" size={30} color={colors.muted} />
                  <Text style={styles.mapEmptyText}>{gpsStatusMessage}</Text>
                  <TouchableOpacity style={styles.detectBtn} onPress={() => onDetectLocation && onDetectLocation()} activeOpacity={0.8}>
                    <Icon name="gps_fixed" size={18} color={colors.primary} />
                    <Text style={styles.detectBtnText}>{t('report.useCurrentLocation')}</Text>
                  </TouchableOpacity>
                </View>
              )}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{t('report.streetAddressLabel')}</Text>
                <TextInput
                  style={[styles.input, errors.locationName && styles.inputError]}
                  value={locationName}
                  onChangeText={(v) => {
                    setLocationName(v);
                    coordsLockedRef.current = true;
                    clearError('locationName');
                    if (errors.location) setErrors((p) => ({ ...p, location: undefined }));
                    scheduleResolve(v);
                  }}
                  placeholder={t('report.streetAddressPlaceholder')}
                  placeholderTextColor={colors.muted}
                />
                {coordinates ? (
                  <View style={styles.autoNote}>
                    <Icon name="gps_fixed" size={12} color={colors.secondary} />
                    <Text style={styles.autoNoteText}>{t('report.addressDetected')}</Text>
                  </View>
                ) : null}
                {geoResolving ? (
                  <View style={styles.autoNote}>
                    <ActivityIndicator size="small" color={colors.secondary} />
                    <Text style={styles.autoNoteText}>{t('report.pinResolving')}</Text>
                  </View>
                ) : geoResolveError ? (
                  <View style={styles.autoNote}>
                    <Icon name="error_outline" size={12} color={colors.error} />
                    <Text style={[styles.autoNoteText, { color: colors.error }]}>
                      {geoResolveError}
                    </Text>
                  </View>
                ) : resolvedCoords ? (
                  <View style={styles.autoNote}>
                    <Icon name="location_on" size={12} color={colors.success} />
                    <Text style={styles.autoNoteText}>
                      {t('report.pinnedTo', {
                        lat: resolvedCoords.latitude.toFixed(5),
                        lng: resolvedCoords.longitude.toFixed(5),
                      })}
                    </Text>
                  </View>
                ) : null}
                {errors.locationName ? <Text style={styles.errorText}>{errors.locationName}</Text> : null}
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{t('report.pincodeLabel')}</Text>
                <TextInput
                  style={[styles.input, errors.pincode && styles.inputError]}
                  value={pincode}
                  onChangeText={(v) => {
                    const next = v.replace(/\D/g, '').slice(0, 6);
                    setPincode(next);
                    coordsLockedRef.current = true;
                    clearError('pincode');
                    if (errors.location) setErrors((p) => ({ ...p, location: undefined }));
                    scheduleResolve(next);
                  }}
                  keyboardType="numeric"
                  maxLength={6}
                  placeholder={t('report.pincodeLabel')}
                  placeholderTextColor={colors.muted}
                />
                {errors.pincode ? <Text style={styles.errorText}>{errors.pincode}</Text> : null}
                {errors.location ? <Text style={styles.errorText}>{errors.location}</Text> : null}
              </View>
            </View>

            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{t('report.issueDetailsTitle')}</Text>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{t('report.shortDescriptionLabel')}</Text>
                <TextInput
                  style={[styles.input, styles.textArea, errors.description && styles.inputError]}
                  placeholder={t('report.descriptionPlaceholder')}
                  placeholderTextColor={colors.muted}
                  multiline
                  numberOfLines={4}
                  value={description}
                  onChangeText={(v) => {
                    setDescription(v);
                    clearError('description');
                  }}
                />
                {errors.description ? <Text style={styles.errorText}>{errors.description}</Text>
 : null}
              </View>

              <View style={[styles.hazardBox, isSafetyHazard && styles.hazardBoxActive]}>
                <View style={styles.hazardBody}>
                  <View style={styles.hazardHeader}>
                    <Icon name="warning" size={18} color={isSafetyHazard ? colors.error : colors['base-content']} />
                    <Text style={[styles.hazardTitle, isSafetyHazard && { color: colors.error }]}>
                      {t('report.emergencyTitle')}
                    </Text>
                  </View>
                  <Text style={styles.hazardSub}>{t('report.emergencySub')}</Text>
                </View>
                <Switch
                  value={isSafetyHazard}
                  onValueChange={setIsSafetyHazard}
                  trackColor={{ false: colors['base-300'], true: colors['error-container'] }}
                  thumbColor={isSafetyHazard ? colors.error : colors['base-100']}
                />
              </View>
            </View>
          </View>
        )}

        {/* Step 4 — AI Duplicate Check */}
        {step === 4 && (
          <View style={styles.stepContainer}>
            <View style={styles.aiScanHead}>
              <View style={styles.aiScanBadge}>
                <PulseRing>
                  <Icon name="magic_button" size={26} color={colors['primary-content']} />
                </PulseRing>
              </View>
              <Text style={[styles.stepHeading, { textAlign: 'center' }]}>{t('report.aiScanningTitle')}</Text>
              <Text style={[styles.stepSub, { textAlign: 'center' }]}>{t('report.aiScanningSub')}</Text>
            </View>

            <View style={styles.aiInfoBanner}>
              <Icon name="info" size={16} color={colors.primary} />
              <Text style={styles.aiInfoText}>{t('report.aiDupInfo')}</Text>
            </View>

            {duplicates.slice(0, 3).map(({ issue: dup, distanceMeters }) => {
              const dupId = dup.ticketId || dup._id || dup.id;
              const thumb = dup.media && dup.media[0] ? dup.media[0].url || dup.media[0].uri : null;
              const timeAgo = dup.reportedAt ? localizedTimeAgo(dup.reportedAt, t) : '';
              return (
                <View key={dupId} style={styles.dupCard}>
                  <View style={styles.dupTop}>
                    {thumb ? (
                      <Image source={{ uri: thumb }} style={styles.dupThumb} resizeMode="cover" />
                    ) : (
                      <View style={styles.dupThumb}>
                        <Icon name="construction" size={28} color={colors.primary} />
                      </View>
                    )}
                    <View style={styles.dupInfo}>
                      <View style={styles.dupChips}>
                        <StatusBadge status={dup.status || 'Reported'} />
                        <View style={styles.distChip}>
                          <Icon name="near_me" size={12} color={colors.muted} />
                          <Text style={styles.distText}>{formatDistance(distanceMeters)}</Text>
                        </View>
                      </View>
                      <Text style={styles.dupTitle} numberOfLines={2}>{dup.title}</Text>
                      <Text style={styles.dupTime}>{timeAgo}</Text>
                    </View>
                  </View>
                  <TouchableOpacity style={styles.joinBtn} onPress={() => handleJoin(dup)} disabled={joiningId === dupId} activeOpacity={0.8}>
                    {joiningId === dupId ? (
                      <ActivityIndicator size="small" color={colors['primary-content']} />
                    ) : (
                      <>
                        <Icon name="thumb_up" size={16} color={colors['primary-content']} />
                        <Text style={styles.joinBtnText}>{t('report.joinThisIssue')}</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}

        {/* Step 5 — Review & Submit */}
        {step === 5 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepHeading}>{t('report.reviewTitle')}</Text>
            <Text style={styles.stepSub}>{t('report.reviewSub')}</Text>

            <View style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <View style={styles.summaryIcon}>
                  <Icon name={category?.icon} size={18} color={colors.primary} />
                </View>
                <View style={styles.summaryBody}>
                  <Text style={styles.summaryLabel}>{t('report.reviewCategory')}</Text>
                  <Text style={styles.summaryValue}>{category ? categoryLabel(t, category.id) : ''}</Text>
                </View>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryRow}>
                <View style={styles.summaryIcon}>
                  <Icon name="location_on" size={18} color={colors.primary} />
                </View>
                <View style={styles.summaryBody}>
                  <Text style={styles.summaryLabel}>{t('report.reviewLocation')}</Text>
                  <Text style={styles.summaryValue}>{locationName}, {pincode}</Text>
                </View>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryRow}>
                <View style={styles.summaryIcon}>
                  <Icon name="chat_bubble" size={18} color={colors.primary} />
                </View>
                <View style={styles.summaryBody}>
                  <Text style={styles.summaryLabel}>{t('report.reviewDescription')}</Text>
                  <Text style={styles.summaryValue} numberOfLines={3}>{description}</Text>
                </View>
              </View>
              {isSafetyHazard && (
                <>
                  <View style={styles.summaryDivider} />
                  <View style={styles.emergencyFlag}>
                    <Icon name="warning" size={16} color={colors.error} />
                    <Text style={styles.emergencyFlagText}>{t('report.critical')} · {t('report.emergencyTitle')}</Text>
                  </View>
                </>
              )}
              {media.length > 0 && (
                <>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryRow}>
                    <View style={styles.summaryIcon}>
                      <Icon name="photo_library" size={18} color={colors.primary} />
                    </View>
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>{t('report.attachedMediaLabel')}</Text>
                      <View style={styles.reviewMediaRow}>
                        {media.slice(0, 4).map((m, idx) =>
                          isVideoAsset(m) ? (
                            <View key={idx} style={styles.reviewMediaThumb}>
                              <Icon name="videocam" size={18} color={colors.primary} />
                            </View>
                          ) : (
                            <Image key={idx} source={{ uri: m.uri }} style={styles.reviewMediaThumb} resizeMode="cover" />
                          )
                        )}
                        {media.length > 4 && (
                          <View style={styles.reviewMediaThumb}>
                            <Text style={styles.reviewMediaMore}>+{media.length - 4}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                </>
              )}
            </View>

            <View style={styles.rewardBanner}>
              <Icon name="verified" size={20} color={colors.secondary} />
              <Text style={styles.rewardText}>{t('report.rewardEarned')}</Text>
            </View>

            {uploading && (
              <View style={styles.uploadBox}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.uploadText}>
                  {t('report.uploadingMedia')} {t('report.uploadProgress', { done: uploadDone, total: uploadTotal })}
                </Text>
              </View>
            )}
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Footer Navigation */}
      <View style={styles.bottomNav}>
        {step === 1 && (
          <>
            <TouchableOpacity style={[styles.prevBtn, styles.ghostNavBtn]} onPress={() => setStep(2)} disabled={uploading}>
              <Text style={styles.prevBtnText}>{t('report.evidenceSkip')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.nextBtn, media.length === 0 && styles.btnDisabled]}
              disabled={media.length === 0}
              onPress={() => setStep(2)}
            >
              <Text style={styles.nextBtnText}>{t('report.nextStep')}</Text>
              <Icon name="arrow_forward" size={16} color={colors['primary-content']} />
            </TouchableOpacity>
          </>
        )}
        {step === 2 && (
          <TouchableOpacity style={[styles.nextBtn, styles.fullBtn, !category && styles.btnDisabled]} disabled={!category} onPress={() => setStep(3)}>
            <Text style={styles.nextBtnText}>{t('report.nextStep')}</Text>
            <Icon name="arrow_forward" size={16} color={colors['primary-content']} />
          </TouchableOpacity>
        )}
        {step === 3 && (
          <>
            <TouchableOpacity style={styles.prevBtn} onPress={() => setStep(2)} disabled={uploading}>
              <Text style={styles.prevBtnText}>{t('common.back')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.nextBtn} onPress={handleNextFromLocation}>
              <Text style={styles.nextBtnText}>{t('report.nextStep')}</Text>
              <Icon name="arrow_forward" size={16} color={colors['primary-content']} />
            </TouchableOpacity>
          </>
        )}
        {step === 4 && (
          <TouchableOpacity style={[styles.fullBtnOutline, styles.fullBtn]} onPress={() => setStep(5)}>
            <Text style={styles.outlineBtnText}>{t('report.noneMatchCreateNew')}</Text>
          </TouchableOpacity>
        )}
        {step === 5 && (
          <>
            <TouchableOpacity style={[styles.prevBtn, styles.ghostNavBtn]} onPress={() => setStep(3)} disabled={submitting}>
              <Text style={styles.prevBtnText}>{t('report.editDetails')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.nextBtn, { backgroundColor: colors.secondary }]} onPress={handleSubmit} disabled={submitting}>
              {submitting ? (
                <>
                  <ActivityIndicator size="small" color={colors['primary-content']} />
                  <Text style={styles.nextBtnText}>{t('report.processing')}</Text>
                </>
              ) : (
                <>
                  <Icon name="send" size={16} color={colors['primary-content']} />
                  <Text style={styles.nextBtnText}>{t('report.submitReport')}</Text>
                </>
              )}
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors['base-200'] },
    topHeader: {
      height: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      backgroundColor: colors['base-100'],
      borderBottomWidth: 1,
      borderBottomColor: colors['base-300'],
    },
    cancelBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
    headerTitleContainer: { alignItems: 'center', flexShrink: 1 },
    headerTitle: { fontSize: 18, fontFamily: 'Outfit-Bold', fontWeight: '700', color: colors['base-content'] },
    headerSub: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted },

    progressBarBg: { height: 4, backgroundColor: colors['base-300'] },
    progressBarFill: { height: 4, backgroundColor: colors.primary },

    content: { padding: 16 },
    stepContainer: { gap: 16 },
    stepHeading: { fontSize: 20, fontFamily: 'Outfit-Bold', fontWeight: '700', color: colors['base-content'] },
    stepSub: { fontSize: 14, fontFamily: 'Inter-Regular', color: colors.muted, lineHeight: 20 },

    // Step 1 — Evidence
    mediaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    mediaTile: { width: 84, height: 84, borderRadius: 12, overflow: 'hidden', backgroundColor: colors['base-200'] },
    mediaImage: { width: '100%', height: '100%' },
    videoTile: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors['primary-container'] },
    videoTileWrap: { flex: 1 },
    playBadge: { position: 'absolute', right: 4, bottom: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
    mediaRemove: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.error, alignItems: 'center', justifyContent: 'center' },

    viewfinder: { width: '100%', aspectRatio: 0.72, borderRadius: 24, overflow: 'hidden', backgroundColor: '#1F2130', alignItems: 'center', justifyContent: 'center' },
    corner: { position: 'absolute', width: 24, height: 24, borderColor: 'rgba(255,255,255,0.75)' },
    cornerTL: { top: 14, left: 14, borderTopWidth: 2.5, borderLeftWidth: 2.5, borderTopLeftRadius: 6 },
    cornerTR: { top: 14, right: 14, borderTopWidth: 2.5, borderRightWidth: 2.5, borderTopRightRadius: 6 },
    cornerBL: { bottom: 14, left: 14, borderBottomWidth: 2.5, borderLeftWidth: 2.5, borderBottomLeftRadius: 6 },
    cornerBR: { bottom: 14, right: 14, borderBottomWidth: 2.5, borderRightWidth: 2.5, borderBottomRightRadius: 6 },
    crosshair: { color: 'rgba(255,255,255,0.5)', fontSize: 52, lineHeight: 60, textAlign: 'center' },
    viewfinderHint: { position: 'absolute', bottom: 16, alignSelf: 'center', color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600' },

    captureRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
    captureSide: { alignItems: 'center', gap: 4, flex: 1 },
    captureLabel: { fontSize: 12, fontFamily: 'Inter-Medium', color: colors.muted },
    shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 5, borderColor: colors['base-300'], backgroundColor: colors['base-100'], alignItems: 'center', justifyContent: 'center' },
    shutterInner: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary },

    // Step 2 — Category
    aiBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      backgroundColor: colors['primary-container'],
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.primary + '40',
    },
    aiBannerTouch: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    aiBannerIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors['base-100'], alignItems: 'center', justifyContent: 'center' },
    aiBannerText: { fontSize: 14, fontFamily: 'Outfit-Bold', fontWeight: '700', color: colors['primary-container-content'] },
    aiBannerSub: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted },
    aiBannerSkeleton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      backgroundColor: colors['base-200'],
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors['base-300'],
    },
    aiNoMatchBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      padding: 12,
      backgroundColor: colors['base-200'],
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors['base-300'],
    },
    aiAltChip: {
      backgroundColor: colors['base-100'],
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors['base-300'],
    },
    aiAltChipText: {
      fontSize: 12,
      fontFamily: 'Inter-Medium',
      fontWeight: '600',
      color: colors.primary,
    },
    aiConfidenceBadge: {
      backgroundColor: colors.primary + '20',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 8,
    },
    aiConfidenceText: {
      fontSize: 11,
      fontFamily: 'Inter-Medium',
      fontWeight: '600',
      color: colors.primary,
    },
    aiDismissBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
    catTile: { width: '48%', minHeight: 104, padding: 12, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors['base-100'], borderRadius: 16, borderWidth: 2, borderColor: colors['base-300'] },
    catTileSelected: { borderColor: colors.primary, backgroundColor: colors['primary-container'] + '55' },
    catTileLabel: { fontSize: 13, fontFamily: 'Inter-Medium', color: colors.muted, textAlign: 'center', lineHeight: 18 },
    catTileLabelSelected: { color: colors.primary, fontWeight: '700' },
    catCheck: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },

    // Step 3 — Location & Details
    sectionCard: { backgroundColor: colors['base-100'], borderRadius: 16, borderWidth: 1, borderColor: colors['base-300'], padding: 16, gap: 14 },
    sectionTitle: { fontSize: 16, fontFamily: 'Outfit-Bold', color: colors['base-content'], fontWeight: '700' },
    mapPreview: { height: 170, borderRadius: 12, overflow: 'hidden', backgroundColor: colors['base-200'], alignItems: 'center', justifyContent: 'center' },
    mapCanvas: { ...StyleSheet.absoluteFillObject },
    mapPinWrap: { position: 'absolute', top: '50%', left: '50%', marginLeft: -15, marginTop: -30 },
    mapRecenter: { position: 'absolute', right: 10, bottom: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: colors['base-100'], alignItems: 'center', justifyContent: 'center', elevation: 3 },
    mapEmpty: { height: 150, borderRadius: 12, backgroundColor: colors['base-200'], borderWidth: 1, borderColor: colors['base-300'], borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
    mapEmptyText: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted, textAlign: 'center' },
    detectBtn: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors['primary-container'], borderRadius: 12, borderWidth: 1, borderColor: colors.primary + '40', paddingHorizontal: 16 },
    detectBtnText: { fontSize: 14, fontFamily: 'Outfit-Bold', color: colors['primary-container-content'], fontWeight: '700' },
    autoNote: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    autoNoteText: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.secondary },
    fieldGroup: { gap: 6 },
    label: { fontSize: 14, fontFamily: 'Outfit-Bold', color: colors['base-content'] },
    input: { backgroundColor: colors['base-100'], borderWidth: 1, borderColor: colors['base-300'], borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, fontFamily: 'Inter-Regular', color: colors['base-content'] },
    inputError: { borderColor: colors.error },
    errorText: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.error },
    textArea: { minHeight: 90, textAlignVertical: 'top' },
    hazardBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, backgroundColor: colors['error-container'] + '33', borderWidth: 1, borderColor: colors.error + '45', borderRadius: 16 },
    hazardBoxActive: { borderColor: colors.error, backgroundColor: colors['error-container'] + '66' },
    hazardBody: { flex: 1, marginRight: 12 },
    hazardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    hazardTitle: { fontSize: 14, fontFamily: 'Outfit-Bold', color: colors['base-content'], fontWeight: '700' },
    hazardSub: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted, marginTop: 4 },

    // Step 4 — Duplicate Check
    aiScanHead: { alignItems: 'center', gap: 8, paddingHorizontal: 8 },
    aiScanBadge: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    aiInfoBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: colors['primary-container'] + '55', borderRadius: 12, borderWidth: 1, borderColor: colors.primary + '30' },
    aiInfoText: { flex: 1, fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted, lineHeight: 18 },
    dupCard: { backgroundColor: colors['base-100'], borderRadius: 16, borderWidth: 1, borderColor: colors['base-300'], padding: 12, gap: 12 },
    dupTop: { flexDirection: 'row', gap: 12 },
    dupThumb: { width: 92, height: 100, borderRadius: 12, backgroundColor: colors['base-200'], alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    dupInfo: { flex: 1, gap: 6 },
    dupChips: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    distChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, backgroundColor: colors['base-200'] },
    distText: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted },
    dupTitle: { fontSize: 14, fontFamily: 'Outfit-Bold', color: colors['base-content'], fontWeight: '600' },
    dupTime: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted },
    joinBtn: { height: 44, borderRadius: 12, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    joinBtnText: { fontSize: 14, fontFamily: 'Outfit-Bold', color: colors['primary-content'], fontWeight: '700' },

    // Step 5 — Review
    summaryCard: { backgroundColor: colors['base-100'], borderRadius: 16, borderWidth: 1, borderColor: colors['base-300'], padding: 16, gap: 12 },
    summaryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    summaryIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors['primary-container'], alignItems: 'center', justifyContent: 'center' },
    summaryBody: { flex: 1, gap: 2 },
    summaryLabel: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted },
    summaryValue: { fontSize: 14, fontFamily: 'Inter-Medium', color: colors['base-content'] },
    summaryDivider: { height: 1, backgroundColor: colors['base-300'] },
    emergencyFlag: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: 12, backgroundColor: colors['error-container'] + '50', borderWidth: 1, borderColor: colors.error + '40' },
    emergencyFlagText: { fontSize: 13, fontFamily: 'Inter-Bold', color: colors.error, fontWeight: '700' },
    reviewMediaRow: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },
    reviewMediaThumb: { width: 64, height: 64, borderRadius: 12, backgroundColor: colors['base-200'], alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    reviewMediaMore: { fontSize: 14, fontFamily: 'Outfit-Bold', color: colors.primary, fontWeight: '700' },
    rewardBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, backgroundColor: colors['secondary-container'] + '50', borderRadius: 16, borderWidth: 1, borderColor: colors['secondary-container'] },
    rewardText: { fontSize: 14, fontFamily: 'Inter-Medium', color: colors['secondary-container-content'], flex: 1 },
    uploadBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, backgroundColor: colors['base-200'], borderRadius: 12 },
    uploadText: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted, flex: 1 },

    // Success
    successContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
    successBadge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
    successTitle: { fontSize: 24, fontFamily: 'Outfit-Bold', color: colors['base-content'], textAlign: 'center', marginTop: 12 },
    successSub: { fontSize: 15, fontFamily: 'Inter-Regular', color: colors.muted, textAlign: 'center', lineHeight: 22, marginBottom: 12 },
    trackingCard: { alignSelf: 'stretch', alignItems: 'center', gap: 4, padding: 16, backgroundColor: colors['base-100'], borderRadius: 16, borderWidth: 1, borderColor: colors['base-300'], marginBottom: 16 },
    trackingLabel: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted },
    trackingValue: { fontSize: 22, fontFamily: 'Outfit-Bold', color: colors.primary, fontWeight: '800', letterSpacing: 0.5 },
    trackingHint: { fontSize: 12, fontFamily: 'Inter-Regular', color: colors.muted, textAlign: 'center' },

    // Footer nav
    bottomNav: { minHeight: 64, backgroundColor: colors['base-100'], borderTopWidth: 1, borderTopColor: colors['base-300'], paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    prevBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 },
    prevBtnText: { fontSize: 14, fontFamily: 'Outfit-Bold', color: colors['base-content'] },
    ghostNavBtn: { borderWidth: 1, borderColor: colors['base-300'] },
    nextBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.primary, paddingHorizontal: 24, paddingVertical: 13, borderRadius: 16 },
    nextBtnText: { fontSize: 14, fontFamily: 'Outfit-Bold', color: colors['primary-content'], fontWeight: '700' },
    fullBtn: { flex: 1, justifyContent: 'center' },
    btnDisabled: { opacity: 0.45 },
    fullBtnOutline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.primary, borderRadius: 16, paddingVertical: 13 },
    outlineBtnText: { fontSize: 14, fontFamily: 'Outfit-Bold', color: colors.primary, fontWeight: '700' },
    successGhost: { alignSelf: 'stretch' },
  });
}
