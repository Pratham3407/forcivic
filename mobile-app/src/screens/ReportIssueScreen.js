import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, Switch } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import { CATEGORIES, calculatePriorityScore } from '../shared/constants';
import { isValidTitle, isValidDescription, isValidLocationName, isValidPincode } from '../utils/validation';

export default function ReportIssueScreen({
  existingIssues = [],
  userName = 'Ananya Roy',
  defaultPincode = '',
  coordinates = null,
  locationStatus = 'idle',
  locationError = null,
  onDetectLocation = null,
  onSubmitReport,
  onCancel,
}) {
  const [step, setStep] = useState(1); // 1: Category, 2: Details, 3: Location, 4: Review
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isSafetyHazard, setIsSafetyHazard] = useState(false);
  const [locationName, setLocationName] = useState('Main Road, Ward 88');
  const [pincode, setPincode] = useState(defaultPincode);
  const [errors, setErrors] = useState({});

  const clearError = (key) => setErrors((prev) => ({ ...prev, [key]: undefined }));

  const gpsStatusTitle =
    coordinates
      ? 'GPS Location Detected'
      : locationStatus === 'requesting'
      ? 'Detecting location…'
      : locationStatus === 'services_disabled'
      ? 'Location services are disabled'
      : locationStatus === 'denied' || locationStatus === 'permanently_denied'
      ? 'Location permission needed'
      : locationStatus === 'error'
      ? 'Could not detect location'
      : 'Detect Current Location';

  const gpsStatusMessage =
    coordinates
      ? 'Your report will be geotagged with this position.'
      : locationError && locationError.message
      ? locationError.message
      : locationStatus === 'requesting'
      ? 'Getting your coordinates…'
      : locationStatus === 'granted' || locationStatus === 'idle'
      ? 'Use your current location to auto-fill the pincode.'
      : 'Tap below to retry.';

  const handleNext = () => {
    const nextErrors = {};
    if (step === 2) {
      if (!isValidTitle(title)) nextErrors.title = 'Title must be at least 5 characters.';
      if (!isValidDescription(description)) nextErrors.description = 'Description must be at least 10 characters.';
    } else if (step === 3) {
      if (!isValidLocationName(locationName)) nextErrors.locationName = 'Enter a valid landmark or street address.';
      if (!isValidPincode(pincode)) nextErrors.pincode = 'Enter a valid 6-digit pincode.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) {
      setStep(step + 1);
    }
  };

  const calculatedScore = calculatePriorityScore({
    categorySeverity: category?.severityScore || 3.0,
    upvotes: 1,
    duplicateReports: 1,
    proximitySensitiveSite: false,
    hoursOpen: 0,
    isSafetyHazard,
  });

  const handleSubmit = () => {
    const nextErrors = {};
    if (!isValidTitle(title)) nextErrors.title = 'Title must be at least 5 characters.';
    if (!isValidDescription(description)) nextErrors.description = 'Description must be at least 10 characters.';
    if (!isValidLocationName(locationName)) nextErrors.locationName = 'Enter a valid landmark or street address.';
    if (!isValidPincode(pincode)) nextErrors.pincode = 'Enter a valid 6-digit pincode.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setStep(Object.keys(nextErrors).some((k) => k === 'title' || k === 'description') ? 2 : 3);
      return;
    }

    const newIssue = {
      id: `TKT-2026-${pincode}-${Math.floor(100 + Math.random() * 900)}`,
      category: category.name,
      categoryId: category.id,
      title: title || `${category.name} Issue`,
      description: description || 'No detailed description provided.',
      locationName: locationName,
      pincode: pincode,
      coordinates: coordinates || null,
      latitude: coordinates ? coordinates.latitude : undefined,
      longitude: coordinates ? coordinates.longitude : undefined,
      photoUrl: 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
      status: 'Reported',
      priorityScore: calculatedScore,
      isSafetyHazard: isSafetyHazard,
      reportedByName: userName,
      reportedBy: { name: userName, points: 240, pincode: pincode },
      upvotes: 1,
      duplicateReports: 1,
      department: category.department,
      assignedWorker: null,
      slaHoursTotal: category.slaHours,
      slaHoursRemaining: category.slaHours,
      reportedAt: 'Just now',
      timeline: [
        { status: 'Reported', time: 'Just now', note: 'Issue submitted via ForCivic mobile application.' }
      ]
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
          <Text style={styles.headerTitle}>Report an Issue</Text>
          <Text style={styles.headerSub}>Step {step} of 4</Text>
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
            <Text style={styles.stepHeading}>Select Issue Category</Text>
            <Text style={styles.stepSub}>Choose the category that best describes the civic problem</Text>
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
                      <Text style={[styles.catName, isSelected && styles.catNameSelected]}>{cat.name}</Text>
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
            <Text style={styles.stepHeading}>Issue Details & Photo Evidence</Text>
            <Text style={styles.stepSub}>Provide clear information to expedite civic dispatch</Text>

            {/* Photo Mock Viewfinder */}
            <View style={styles.viewfinder}>
              <Icon name="photo_camera" size={36} color={COLORS.primary} />
              <Text style={styles.viewfinderText}>Capture Evidence Photo</Text>
              <Text style={styles.viewfinderSub}>Tap to open camera or upload image</Text>
            </View>

            {/* Form Fields */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Title</Text>
              <TextInput
                style={[styles.input, errors.title && styles.inputError]}
                placeholder="e.g. Deep Pothole on Main Road Crossing"
                placeholderTextColor={COLORS.outline}
                value={title}
                onChangeText={(t) => {
                  setTitle(t);
                  clearError('title');
                }}
              />
              {errors.title ? <Text style={styles.errorText}>{errors.title}</Text> : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Detailed Description</Text>
              <TextInput
                style={[styles.input, styles.textArea, errors.description && styles.inputError]}
                placeholder="Describe the issue scale, hazard level, and exact landmark..."
                placeholderTextColor={COLORS.outline}
                multiline
                numberOfLines={4}
                value={description}
                onChangeText={(t) => {
                  setDescription(t);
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
                    Public Safety Hazard
                  </Text>
                </View>
                <Text style={styles.hazardSub}>
                  Exposed high-voltage wires, open manholes, active water leakage
                </Text>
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
            <Text style={styles.stepHeading}>Location Tagging</Text>
            <Text style={styles.stepSub}>Ensure accurate GPS geotagging for municipal workers</Text>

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
                  {coordinates ? 'Refresh Location' : 'Use Current Location'}
                </Text>
              </TouchableOpacity>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Landmark / Street Address</Text>
                <TextInput
                  style={[styles.input, errors.locationName && styles.inputError]}
                  value={locationName}
                  onChangeText={(t) => {
                    setLocationName(t);
                    clearError('locationName');
                  }}
                />
                {errors.locationName ? <Text style={styles.errorText}>{errors.locationName}</Text> : null}
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Pincode</Text>
                <TextInput
                  style={[styles.input, errors.pincode && styles.inputError]}
                  value={pincode}
                  onChangeText={(t) => {
                    setPincode(t.replace(/\D/g, '').slice(0, 6));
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
            <Text style={styles.stepHeading}>Review & Submit</Text>
            <Text style={styles.stepSub}>Verify report details before final broadcast</Text>

            <View style={[styles.reviewCard, SHADOWS.card]}>
              <View style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>Category:</Text>
                <Text style={styles.reviewVal}>{category.name}</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>Department:</Text>
                <Text style={styles.reviewVal}>{category.department}</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>Target SLA:</Text>
                <Text style={styles.reviewVal}>{category.slaHours} Hours</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>Priority Score:</Text>
                <Text style={[styles.reviewVal, { color: COLORS.primary, fontWeight: '700' }]}>
                  {calculatedScore} / 5.0 {isSafetyHazard && '(CRITICAL)'}
                </Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>Location:</Text>
                <Text style={styles.reviewVal}>{locationName} ({pincode})</Text>
              </View>
            </View>

            <View style={styles.rewardBanner}>
              <Icon name="verified" size={20} color={COLORS.secondary} />
              <Text style={styles.rewardText}>
                Submitting this verified issue earns you +25 Civic Points!
              </Text>
            </View>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Footer Navigation Buttons */}
      <View style={styles.bottomNav}>
        {step > 1 ? (
          <TouchableOpacity style={styles.prevBtn} onPress={() => setStep(step - 1)}>
            <Text style={styles.prevBtnText}>Back</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.prevBtn} onPress={onCancel}>
            <Text style={styles.prevBtnText}>Cancel</Text>
          </TouchableOpacity>
        )}

        {step < 4 ? (
          <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
            <Text style={styles.nextBtnText}>Next Step</Text>
            <Icon name="arrow_forward" size={16} color={COLORS.onPrimary} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.nextBtn, { backgroundColor: COLORS.secondary }]} onPress={handleSubmit}>
            <Text style={styles.nextBtnText}>Submit Issue</Text>
            <Icon name="check" size={16} color={COLORS.onPrimary} />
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

  viewfinder: { height: 140, borderRadius: RADIUS.xl, borderWidth: 2, borderColor: COLORS.outlineVariant, borderStyle: 'dashed', backgroundColor: COLORS.surfaceContainerLow, alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 8 },
  viewfinderText: { ...FONTS.labelLg, color: COLORS.primary },
  viewfinderSub: { ...FONTS.labelSm, color: COLORS.outline },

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

  bottomNav: { height: 64, backgroundColor: COLORS.surfaceContainerLowest, borderTopWidth: 1, borderTopColor: COLORS.outlineVariant, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  prevBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: RADIUS.lg },
  prevBtnText: { ...FONTS.labelLg, color: COLORS.onSurfaceVariant },
  nextBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: RADIUS.xl },
  nextBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary, fontWeight: '700' },
});
