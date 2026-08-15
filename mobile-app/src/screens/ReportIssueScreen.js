import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, Switch, Image, Alert, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { getThumbnailAsync } from 'expo-video-thumbnails';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { CATEGORIES, calculatePriorityScore, MEDIA_LIMITS } from '../shared/constants';
import { isValidTitle, isValidDescription, isValidLocationName, isValidPincode } from '../utils/validation';
import { findDuplicateIssues } from '../utils/duplicateDetection';
import { api } from '../services/api';
import { useI18n } from '../i18n/LanguageContext';
import { categoryLabel } from '../i18n';

const MAX_MEDIA = MEDIA_LIMITS?.MAX_FILES || 6;

function isVideoAsset(asset) {
  const mime = asset?.mimeType || '';
  return mime.startsWith('video') || /\.(mp4|mov|webm)$/i.test(asset?.fileName || asset?.uri || '');
}

// Local (pre-upload) video preview: generates a real frame thumbnail from the
// picked video file via expo-video-thumbnails, so the tile is never a generic
// placeholder. Falls back to a videocam tile on failure.
function LocalVideoThumb({ uri, fallbackIcon = 'video_library' }) {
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
        <Icon name={fallbackIcon} size={26} color={COLORS.primary} />
      </View>
    );
  }
  return (
    <View style={styles.videoTile}>
      <ActivityIndicator size="small" color={COLORS.primary} />
    </View>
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
}) {
  const { t } = useI18n();
  const [step, setStep] = useState(1); // 1: Category, 2: Details+Evidence, 3: Location, 4: Review
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isSafetyHazard, setIsSafetyHazard] = useState(false);
  const [media, setMedia] = useState([]); // picked assets { uri, fileName, mimeType, type }
  const [locationName, setLocationName] = useState('');
  const [pincode, setPincode] = useState(defaultPincode);
  const [errors, setErrors] = useState({});
  const [duplicates, setDuplicates] = useState([]);
  const [mergedIssueId, setMergedIssueId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadDone, setUploadDone] = useState(0);
  const [uploadTotal, setUploadTotal] = useState(0);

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

  const addPickedAssets = (assets) => {
    if (!assets || assets.length === 0) return;
    setMedia((prev) => {
      const remaining = MAX_MEDIA - prev.length;
      if (remaining <= 0) {
        Alert.alert(t('common.error'), t('report.maxFilesReached', { max: MAX_MEDIA }));
        return prev;
      }
      const add = assets.slice(0, remaining).map((a) => ({
        uri: a.uri,
        fileName: a.fileName || (isVideoAsset(a) ? 'evidence.mp4' : 'evidence.jpg'),
        mimeType: a.mimeType || (isVideoAsset(a) ? 'video/mp4' : 'image/jpeg'),
      }));
      if (assets.length > remaining) {
        Alert.alert(t('common.error'), t('report.maxFilesReached', { max: MAX_MEDIA }));
      }
      return [...prev, ...add];
    });
  };

  const pickFromLibrary = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      allowsMultipleSelection: true,
      selectionLimit: MAX_MEDIA,
      quality: 0.7,
    });
    if (!res.canceled) addPickedAssets(res.assets);
  };

  const takePhoto = async () => {
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });
    if (!res.canceled) addPickedAssets(res.assets);
  };

  const recordVideo = async () => {
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
    });
    if (!res.canceled) addPickedAssets(res.assets);
  };

  const removeMedia = (index) => setMedia((prev) => prev.filter((_, i) => i !== index));

  const handleNext = () => {
    const nextErrors = {};
    if (step === 2) {
      if (!isValidTitle(title)) nextErrors.title = t('report.titleError');
      if (!isValidDescription(description)) nextErrors.description = t('report.descriptionError');
    } else if (step === 3) {
      if (!isValidLocationName(locationName)) nextErrors.locationName = t('report.landmarkError');
      if (!isValidPincode(pincode)) nextErrors.pincode = t('report.pincodeError');
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) {
      if (step === 3) {
        setDuplicates(
          findDuplicateIssues({ categoryId: category.id, pincode, coordinates }, existingIssues)
        );
      }
      setStep(step + 1);
    }
  };

  const handleUpvoteDuplicate = (dupIssue) => {
    const targetId = dupIssue.ticketId || dupIssue._id || dupIssue.id;
    if (!targetId || !onUpvoteIssue) return;
    setMergedIssueId(targetId);
    onUpvoteIssue(targetId, { asDuplicate: true });
  };

  const calculatedScore = calculatePriorityScore({
    categorySeverity: category?.severityScore || 3.0,
    upvotes: 1,
    duplicateReports: 1,
    proximitySensitiveSite: false,
    hoursOpen: 0,
    isSafetyHazard,
  });

  const handleSubmit = async () => {
    const nextErrors = {};
    if (!isValidTitle(title)) nextErrors.title = t('report.titleError');
    if (!isValidDescription(description)) nextErrors.description = t('report.descriptionError');
    if (!isValidLocationName(locationName)) nextErrors.locationName = t('report.landmarkError');
    if (!isValidPincode(pincode)) nextErrors.pincode = t('report.pincodeError');
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setStep(Object.keys(nextErrors).some((k) => k === 'title' || k === 'description') ? 2 : 3);
      return;
    }

    // Upload evidence first (photos/videos). One failure = no report submitted.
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
        Alert.alert(t('common.error'), err?.message || 'Evidence upload failed.');
        return;
      } finally {
        setUploadDone(media.length);
      }
      setUploading(false);
    }

    const newIssue = {
      category: category.name,
      categoryId: category.id,
      title: title || `${category.name} Issue`,
      description: description || '',
      locationName: locationName,
      pincode: pincode,
      latitude: coordinates ? coordinates.latitude : undefined,
      longitude: coordinates ? coordinates.longitude : undefined,
      media: uploadedMedia,
      status: 'Reported',
      priorityScore: calculatedScore,
      isSafetyHazard: isSafetyHazard,
      department: category.department,
      slaHoursTotal: category.slaHours,
      slaHoursRemaining: category.slaHours,
      reportedAt: 'Just now',
    };
    onSubmitReport(newIssue);
  };

  return (
    <View style={styles.root}>
      {/* Step Header */}
      <View style={styles.topHeader}>
        <TouchableOpacity style={styles.cancelBtn} onPress={onCancel}>
          <Icon name="arrow_back" size={20} color={COLORS.onSurfaceVariant} />
        </TouchableOpacity>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>{t('report.title')}</Text>
          <Text style={styles.headerSub}>{t('report.stepOf', { step, total: 4 })}</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress Stepper Bar */}
      <View style={styles.progressBarBg}>
        <View style={[styles.progressBarFill, { width: `${(step / 4) * 100}%` }]} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {step === 1 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepHeading}>{t('report.categoryStepTitle')}</Text>
            <Text style={styles.stepSub}>{t('report.categoryStepSub')}</Text>
            <View style={styles.categoryGrid}>
              {CATEGORIES.map((cat) => {
                const isSelected = category.id === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.catCard, isSelected && styles.catCardSelected]}
                    onPress={() => setCategory(cat)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.catIconCircle, isSelected && styles.catIconCircleSelected]}>
                      <Icon name={cat.icon} size={20} color={isSelected ? COLORS.onPrimary : COLORS.primary} />
                    </View>
                    <View style={styles.catTextContainer}>
                      <Text style={[styles.catName, isSelected && styles.catNameSelected]}>{categoryLabel(t, cat.id)}</Text>
                      <Text style={styles.catExamples} numberOfLines={1}>{cat.examples}</Text>
                    </View>
                    {isSelected && <Icon name="check_circle" size={20} color={COLORS.primary} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {step === 2 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepHeading}>{t('report.detailsStepTitle')}</Text>
            <Text style={styles.stepSub}>{t('report.detailsStepSub')}</Text>

            {/* Evidence uploader */}
            <View style={styles.evidenceSection}>
              <Text style={styles.evidenceHeading}>{t('report.addEvidence')}</Text>
              <Text style={styles.evidenceSub}>{t('report.addEvidenceSub', { max: MAX_MEDIA })}</Text>

              {media.length > 0 && (
                <View style={styles.mediaGrid}>
                  {media.map((m, idx) => (
                    <View key={`${m.uri}-${idx}`} style={styles.mediaTile}>
                      {isVideoAsset(m) ? (
                        <View style={styles.videoTileWrap}>
                          <LocalVideoThumb uri={m.uri} />
                          <View style={styles.playBadge} pointerEvents="none">
                            <Icon name="play_arrow" size={16} color={COLORS.onError} />
                          </View>
                        </View>
                      ) : (
                        <Image source={{ uri: m.uri }} style={styles.mediaImage} resizeMode="cover" />
                      )}
                      <TouchableOpacity style={styles.mediaRemove} onPress={() => removeMedia(idx)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                        <Icon name="close" size={14} color={COLORS.onError} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              {media.length < MAX_MEDIA && (
                <View style={styles.evidenceActions}>
                  <TouchableOpacity style={styles.evidenceBtn} onPress={takePhoto} activeOpacity={0.8}>
                    <Icon name="photo_camera" size={18} color={COLORS.primary} />
                    <Text style={styles.evidenceBtnText}>{t('report.takePhoto')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.evidenceBtn} onPress={recordVideo} activeOpacity={0.8}>
                    <Icon name="videocam" size={18} color={COLORS.primary} />
                    <Text style={styles.evidenceBtnText}>{t('report.takeVideo')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.evidenceBtn} onPress={pickFromLibrary} activeOpacity={0.8}>
                    <Icon name="photo_library" size={18} color={COLORS.primary} />
                    <Text style={styles.evidenceBtnText}>{t('report.chooseFromLibrary')}</Text>
                  </TouchableOpacity>
                </View>
              )}

              {uploading && (
                <View style={styles.uploadBox}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <Text style={styles.uploadText}>
                    {t('report.uploadingMedia')} {t('report.uploadProgress', { done: uploadDone, total: uploadTotal })}
                  </Text>
                </View>
              )}
            </View>

            {/* Form Fields */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>{t('report.titleLabel')}</Text>
              <TextInput
                style={[styles.input, errors.title && styles.inputError]}
                placeholder={t('report.titlePlaceholder')}
                placeholderTextColor={COLORS.outline}
                value={title}
                onChangeText={(v) => {
                  setTitle(v);
                  clearError('title');
                }}
                maxLength={120}
              />
              {errors.title ? <Text style={styles.errorText}>{errors.title}</Text> : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>{t('report.descriptionLabel')}</Text>
              <TextInput
                style={[styles.input, styles.textArea, errors.description && styles.inputError]}
                placeholder={t('report.descriptionPlaceholder')}
                placeholderTextColor={COLORS.outline}
                multiline
                numberOfLines={4}
                value={description}
                onChangeText={(v) => {
                  setDescription(v);
                  clearError('description');
                }}
              />
              {errors.description ? <Text style={styles.errorText}>{errors.description}</Text> : null}
            </View>

            {/* Safety Hazard Toggle */}
            <View style={[styles.hazardBox, isSafetyHazard && styles.hazardBoxActive]}>
              <View style={{ flex: 1 }}>
                <View style={styles.hazardHeader}>
                  <Icon name="warning" size={18} color={isSafetyHazard ? COLORS.error : COLORS.onSurface} />
                  <Text style={[styles.hazardTitle, isSafetyHazard && { color: COLORS.error }]}>
                    {t('report.safetyHazard')}
                  </Text>
                </View>
                <Text style={styles.hazardSub}>{t('report.safetyHazardSub')}</Text>
              </View>
              <Switch
                value={isSafetyHazard}
                onValueChange={setIsSafetyHazard}
                trackColor={{ false: COLORS.outlineVariant, true: COLORS.errorContainer }}
                thumbColor={isSafetyHazard ? COLORS.error : COLORS.surfaceContainerLowest}
              />
            </View>
          </View>
        )}

        {step === 3 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepHeading}>{t('report.locationStepTitle')}</Text>
            <Text style={styles.stepSub}>{t('report.locationStepSub')}</Text>

            <View style={styles.mapCard}>
              <View style={styles.mapCardHeader}>
                <Icon name="location_on" size={20} color={COLORS.primary} />
                <Text style={styles.mapCardTitle}>{gpsStatusTitle}</Text>
              </View>
              {coordinates && (
                <Text style={styles.gpsCoords}>
                  {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}
                </Text>
              )}
              <Text style={styles.gpsStatusMsg}>{gpsStatusMessage}</Text>
              <TouchableOpacity
                style={styles.detectBtn}
                onPress={() => onDetectLocation && onDetectLocation()}
                activeOpacity={0.8}
              >
                <Icon name="gps_fixed" size={18} color={COLORS.primary} />
                <Text style={styles.detectBtnText}>
                  {coordinates ? t('report.refreshLocation') : t('report.useCurrentLocation')}
                </Text>
              </TouchableOpacity>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{t('report.landmarkLabel')}</Text>
                <TextInput
                  style={[styles.input, errors.locationName && styles.inputError]}
                  value={locationName}
                  onChangeText={(v) => {
                    setLocationName(v);
                    clearError('locationName');
                  }}
                />
                {errors.locationName ? <Text style={styles.errorText}>{errors.locationName}</Text> : null}
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{t('report.pincodeLabel')}</Text>
                <TextInput
                  style={[styles.input, errors.pincode && styles.inputError]}
                  value={pincode}
                  onChangeText={(v) => {
                    setPincode(v.replace(/\D/g, '').slice(0, 6));
                    clearError('pincode');
                  }}
                  keyboardType="numeric"
                  maxLength={6}
                />
                {errors.pincode ? <Text style={styles.errorText}>{errors.pincode}</Text> : null}
              </View>
            </View>
          </View>
        )}

        {step === 4 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepHeading}>{t('report.reviewStepTitle')}</Text>
            <Text style={styles.stepSub}>{t('report.reviewStepSub')}</Text>

            {mergedIssueId ? (
              <View style={[styles.dupCard, styles.dupCardSuccess]}>
                <Icon name="check_circle" size={22} color={COLORS.secondary} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.dupSuccessTitle}>{t('report.upvoteAddedTitle')}</Text>
                  <Text style={styles.dupSuccessText}>{t('report.upvoteAddedSub')}</Text>
                </View>
              </View>
            ) : duplicates.length > 0 ? (
              <View style={styles.dupCard}>
                <View style={styles.dupHeader}>
                  <Icon name="warning" size={20} color={COLORS.error} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dupTitle}>{t('report.similarFound')}</Text>
                    <Text style={styles.dupSub}>{t('report.similarFoundSub')}</Text>
                  </View>
                </View>

                {duplicates.slice(0, 3).map(({ issue: dup, distanceMeters }) => {
                  const dupId = dup.ticketId || dup._id || dup.id;
                  return (
                    <TouchableOpacity
                      key={dupId}
                      style={styles.dupRow}
                      onPress={() => handleUpvoteDuplicate(dup)}
                      activeOpacity={0.8}
                    >
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={styles.dupRowTitle} numberOfLines={2}>
                          {dup.title}
                        </Text>
                        <View style={styles.dupRowMeta}>
                          <Text style={styles.dupRowDist}>
                            {distanceMeters >= 1000
                              ? `~${(distanceMeters / 1000).toFixed(1)} km`
                              : `~${distanceMeters} m`}
                          </Text>
                          <Text style={styles.dupRowUpvotes}>
                            {dup.upvotes || 1} {t('feed.peopleConfirmed')}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.dupRowRight}>
                        <StatusBadge status={dup.status || 'Reported'} />
                        <Text style={styles.dupRowAction}>{t('feed.upvote')}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}

                <TouchableOpacity onPress={() => setDuplicates([])} activeOpacity={0.7} style={styles.dupAnywayBtn}>
                  <Text style={styles.dupAnywayText}>{t('report.submitAnyway')}</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={[styles.reviewCard, SHADOWS.card]}>
              <View style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>{t('report.reviewCategory')}:</Text>
                <Text style={styles.reviewVal}>{categoryLabel(t, category.id)}</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>{t('report.reviewDepartment')}:</Text>
                <Text style={styles.reviewVal}>{category.department}</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>{t('report.reviewSla')}:</Text>
                <Text style={styles.reviewVal}>{category.slaHours} h</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>{t('report.reviewPriority')}:</Text>
                <Text style={[styles.reviewVal, { color: COLORS.primary, fontWeight: '700' }]}>
                  {calculatedScore} / 5.0 {isSafetyHazard && `(${t('report.critical')})`}
                </Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>{t('report.reviewLocation')}:</Text>
                <Text style={styles.reviewVal}>{locationName} ({pincode})</Text>
              </View>
              {media.length > 0 && (
                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>{t('detail.evidence')}:</Text>
                  <Text style={styles.reviewVal}>{media.length}</Text>
                </View>
              )}
            </View>

            <View style={styles.rewardBanner}>
              <Icon name="verified" size={20} color={COLORS.secondary} />
              <Text style={styles.rewardText}>{t('report.rewardEarned')}</Text>
            </View>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Footer Navigation Buttons */}
      <View style={styles.bottomNav}>
        {step > 1 ? (
          <TouchableOpacity style={styles.prevBtn} onPress={() => setStep(step - 1)} disabled={uploading}>
            <Text style={styles.prevBtnText}>{t('common.back')}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.prevBtn} onPress={onCancel}>
            <Text style={styles.prevBtnText}>{t('common.cancel')}</Text>
          </TouchableOpacity>
        )}

        {step < 4 ? (
          <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
            <Text style={styles.nextBtnText}>{t('report.nextStep')}</Text>
            <Icon name="arrow_forward" size={16} color={COLORS.onPrimary} />
          </TouchableOpacity>
        ) : mergedIssueId ? (
          <TouchableOpacity style={[styles.nextBtn, { backgroundColor: COLORS.secondary }]} onPress={onCancel}>
            <Text style={styles.nextBtnText}>{t('common.done')}</Text>
            <Icon name="check" size={16} color={COLORS.onPrimary} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.nextBtn, { backgroundColor: COLORS.secondary }]} onPress={handleSubmit} disabled={uploading}>
            {uploading ? (
              <Text style={styles.nextBtnText}>{t('report.uploadingMedia')}</Text>
            ) : (
              <>
                <Text style={styles.nextBtnText}>{t('report.submitIssue')}</Text>
                <Icon name="check" size={16} color={COLORS.onPrimary} />
              </>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  topHeader: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: COLORS.surfaceContainerLowest, borderBottomWidth: 1, borderBottomColor: COLORS.outlineVariant },
  cancelBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  headerTitleContainer: { alignItems: 'center' },
  headerTitle: { ...FONTS.headlineSm, color: COLORS.onSurface },
  headerSub: { ...FONTS.labelSm, color: COLORS.outline },

  progressBarBg: { height: 4, backgroundColor: COLORS.surfaceContainerHigh },
  progressBarFill: { height: 4, backgroundColor: COLORS.primary },

  content: { padding: 16 },
  stepContainer: { gap: 16 },
  stepHeading: { ...FONTS.headlineSm, color: COLORS.onSurface },
  stepSub: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant },

  categoryGrid: { gap: 10, marginTop: 8 },
  catCard: { flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, gap: 12 },
  catCardSelected: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryFixed + '30' },
  catIconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primaryFixed, alignItems: 'center', justifyContent: 'center' },
  catIconCircleSelected: { backgroundColor: COLORS.primary },
  catTextContainer: { flex: 1, gap: 2 },
  catName: { ...FONTS.labelLg, color: COLORS.onSurface },
  catNameSelected: { color: COLORS.primary, fontWeight: '700' },
  catExamples: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, fontSize: 12 },

  evidenceSection: { backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: RADIUS.xl, padding: 14, gap: 10 },
  evidenceHeading: { ...FONTS.labelLg, color: COLORS.onSurface, fontWeight: '700' },
  evidenceSub: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant },
  mediaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mediaTile: { width: 84, height: 84, borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: COLORS.surfaceContainerLow },
  mediaImage: { width: '100%', height: '100%' },
  videoTile: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primaryFixed },
  videoTileWrap: { flex: 1 },
  playBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaRemove: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: COLORS.error, alignItems: 'center', justifyContent: 'center' },
  evidenceActions: { flexDirection: 'row', gap: 8 },
  evidenceBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.primary + '40', backgroundColor: COLORS.primaryFixed },
  evidenceBtnText: { ...FONTS.labelSm, color: COLORS.primary, fontWeight: '600' },
  uploadBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, backgroundColor: COLORS.surfaceContainerLow, borderRadius: RADIUS.lg },
  uploadText: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, flex: 1 },

  fieldGroup: { gap: 6 },
  label: { ...FONTS.labelLg, color: COLORS.onSurface },
  input: { backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingVertical: 12, ...FONTS.bodyLg, color: COLORS.onSurface },
  inputError: { borderColor: COLORS.error },
  errorText: { ...FONTS.labelSm, color: COLORS.error },
  textArea: { minHeight: 90, textAlignVertical: 'top' },

  hazardBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: RADIUS.xl },
  hazardBoxActive: { borderColor: COLORS.error, backgroundColor: COLORS.errorContainer + '40' },
  hazardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hazardTitle: { ...FONTS.labelLg, color: COLORS.onSurface, fontWeight: '700' },
  hazardSub: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, marginTop: 4 },

  mapCard: { backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 16, gap: 16 },
  mapCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mapCardTitle: { ...FONTS.labelLg, color: COLORS.onSurface },
  gpsCoords: { ...FONTS.labelMd, color: COLORS.primary },
  gpsStatusMsg: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, marginTop: -8, lineHeight: 16 },
  detectBtn: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primaryFixed, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.primary + '40' },
  detectBtnText: { ...FONTS.labelLg, color: COLORS.primary },

  reviewCard: { backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 16, gap: 12 },
  reviewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reviewLabel: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant },
  reviewVal: { ...FONTS.labelLg, color: COLORS.onSurface },

  rewardBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, backgroundColor: COLORS.secondaryContainer + '50', borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.secondaryContainer },
  rewardText: { ...FONTS.labelLg, color: COLORS.onSecondaryContainer, flex: 1 },

  dupCard: { gap: 12, backgroundColor: COLORS.errorContainer + '20', borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.error + '60', padding: 14 },
  dupCardSuccess: { backgroundColor: COLORS.secondaryContainer + '50', borderColor: COLORS.secondary, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dupHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dupTitle: { ...FONTS.labelLg, color: COLORS.onSurface, fontWeight: '700' },
  dupSub: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 2 },
  dupSuccessTitle: { ...FONTS.labelLg, color: COLORS.onSecondaryContainer, fontWeight: '700' },
  dupSuccessText: { ...FONTS.bodyMd, color: COLORS.onSecondaryContainer },
  dupRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.outlineVariant },
  dupRowTitle: { ...FONTS.bodyLg, color: COLORS.onSurface, fontWeight: '600' },
  dupRowMeta: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  dupRowDist: { ...FONTS.labelSm, color: COLORS.outline },
  dupRowUpvotes: { ...FONTS.labelSm, color: COLORS.primary },
  dupRowRight: { alignItems: 'flex-end', gap: 6 },
  dupRowAction: { ...FONTS.labelSm, color: COLORS.primary, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  dupAnywayBtn: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12 },
  dupAnywayText: { ...FONTS.labelLg, color: COLORS.onSurfaceVariant, textDecorationLine: 'underline' },

  bottomNav: { height: 64, backgroundColor: COLORS.surfaceContainerLowest, borderTopWidth: 1, borderTopColor: COLORS.outlineVariant, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  prevBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: RADIUS.lg },
  prevBtnText: { ...FONTS.labelLg, color: COLORS.onSurfaceVariant },
  nextBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: RADIUS.xl },
  nextBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary, fontWeight: '700' },
});
