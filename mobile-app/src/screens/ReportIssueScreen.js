import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import { CATEGORIES, calculatePriorityScore } from '../shared/constants';
import Icon from '../components/Icon';

const STEPS = ['Category', 'Details', 'Location', 'Review'];

export default function ReportIssueScreen({ existingIssues, onSubmitReport, onCancel }) {
  const [step, setStep] = useState(0);
  const [selectedCat, setSelectedCat] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locationName, setLocationName] = useState('');
  const [pincode, setPincode] = useState('834001');
  const [isSafetyHazard, setIsSafetyHazard] = useState(false);

  const canProceed = () => {
    if (step === 0) return !!selectedCat;
    if (step === 1) return title.length >= 10 && description.length >= 20;
    if (step === 2) return locationName.length >= 5 && pincode.length === 6;
    return true;
  };

  const handleSubmit = () => {
    const cat = CATEGORIES.find(c => c.id === selectedCat);
    const newIssue = {
      id: `TKT-${new Date().getFullYear()}-${pincode}-${String(Math.floor(Math.random() * 900) + 100)}`,
      category: cat?.name || 'Uncategorized',
      categoryId: selectedCat,
      title,
      description,
      locationName: `${locationName} (${pincode})`,
      pincode,
      coordinates: { latitude: 23.37, longitude: 85.33 },
      photoUrl: null,
      status: 'Reported',
      priorityScore: calculatePriorityScore({
        categorySeverity: cat?.severityScore || 3.0,
        upvotes: 1,
        duplicateReports: 0,
        isSafetyHazard,
      }),
      isSafetyHazard,
      reportedBy: { name: 'You', points: 0, pincode },
      upvotes: 1,
      duplicateReports: 0,
      department: cat?.department || 'Municipal',
      assignedWorker: null,
      officerInCharge: null,
      slaHoursTotal: cat?.slaHours || 48,
      slaHoursRemaining: cat?.slaHours || 48,
      reportedAt: new Date().toLocaleString(),
      timeline: [{ status: 'Reported', time: new Date().toLocaleString(), note: `Reported by citizen.` }],
    };
    onSubmitReport(newIssue);
  };

  return (
    <View style={styles.container}>
      {/* Progress Header */}
      <LinearGradient
        colors={[COLORS.primary, COLORS.primaryContainer]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.progressHeader}
      >
        <TouchableOpacity onPress={onCancel} style={styles.cancelBtn} activeOpacity={0.7}>
          <Icon name="close" size={16} color="#FFF" />
        </TouchableOpacity>

        <Text style={styles.progressTitle}>Report a Civic Issue</Text>

        <View style={styles.stepsRow}>
          {STEPS.map((s, i) => (
            <View key={s} style={styles.stepItem}>
              <View style={[styles.stepDot, i <= step && styles.stepDotActive]}>
                <Text style={[styles.stepDotText, i <= step && styles.stepDotTextActive]}>
                  {i < step ? '✓' : i + 1}
                </Text>
              </View>
              <Text style={[styles.stepLabel, i <= step && styles.stepLabelActive]}>{s}</Text>
              {i < STEPS.length - 1 && (
                <View style={[styles.stepLine, i < step && styles.stepLineActive]} />
              )}
            </View>
          ))}
        </View>
      </LinearGradient>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {/* Step 0: Category */}
        {step === 0 && (
          <View>
            <Text style={styles.fieldLabel}>Select Issue Category</Text>
            <View style={styles.catGrid}>
              {CATEGORIES.map((cat) => {
                const isSelected = selectedCat === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.catCard, isSelected && styles.catCardActive]}
                    onPress={() => setSelectedCat(cat.id)}
                    activeOpacity={0.85}
                  >
                    <Icon name={cat.icon} size={20} />
                    <Text style={[styles.catName, isSelected && styles.catNameActive]} numberOfLines={2}>
                      {cat.name}
                    </Text>
                    <Text style={styles.catSla}>SLA: {cat.slaHours}h</Text>
                    {isSelected && (
                      <View style={styles.catCheck}>
                        <Text style={{ color: '#FFF', fontSize: 10 }}>✓</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Step 1: Details */}
        {step === 1 && (
          <View>
            <Text style={styles.fieldLabel}>Issue Title</Text>
            <TextInput
              style={styles.textInput}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Large pothole near school entrance"
              placeholderTextColor={COLORS.textLow}
            />
            <Text style={styles.charCount}>{title.length}/120</Text>

            <Text style={styles.fieldLabel}>Description</Text>
            <TextInput
              style={[styles.textInput, styles.textArea]}
              value={description}
              onChangeText={setDescription}
              placeholder="Describe the issue in detail: impact on traffic, duration, severity..."
              placeholderTextColor={COLORS.textLow}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
            <Text style={styles.charCount}>{description.length}/500</Text>

            <TouchableOpacity
              style={[styles.hazardToggle, isSafetyHazard && styles.hazardToggleActive]}
              onPress={() => setIsSafetyHazard(!isSafetyHazard)}
              activeOpacity={0.8}
            >
              <Icon name="danger" size={18} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.hazardTitle, isSafetyHazard && { color: COLORS.critical }]}>
                  Safety Hazard Flag
                </Text>
                <Text style={styles.hazardDesc}>
                  Marks issue as immediate danger (auto-escalates to Critical 5.0)
                </Text>
              </View>
              <View style={[styles.toggleDot, isSafetyHazard && styles.toggleDotActive]} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.photoUploadBox} activeOpacity={0.8}>
              <Icon name="camera" size={28} />
              <Text style={styles.photoUploadText}>Add Photo Evidence</Text>
              <Text style={styles.photoUploadHint}>Tap to capture or select an image</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Step 2: Location */}
        {step === 2 && (
          <View>
            <Text style={styles.fieldLabel}>Location / Address</Text>
            <View style={styles.inputWithIcon}>
              <Icon name="pin" size={14} />
              <TextInput
                style={styles.textInputFlat}
                value={locationName}
                onChangeText={setLocationName}
                placeholder="Street, landmark, area name"
                placeholderTextColor={COLORS.textLow}
              />
            </View>

            <Text style={[styles.fieldLabel, { marginTop: 18 }]}>Pincode</Text>
            <View style={styles.inputWithIcon}>
              <Icon name="map" size={14} />
              <TextInput
                style={styles.textInputFlat}
                value={pincode}
                onChangeText={setPincode}
                placeholder="6-digit pincode"
                keyboardType="number-pad"
                maxLength={6}
                placeholderTextColor={COLORS.textLow}
              />
            </View>

            <View style={styles.gpsBox}>
              <Icon name="pin" size={16} />
              <Text style={styles.gpsText}>GPS auto-detect will be available on device</Text>
            </View>
          </View>
        )}

        {/* Step 3: Review */}
        {step === 3 && (
          <View>
            <Text style={styles.reviewSectionTitle}>Review Your Report</Text>
            {[
              { label: 'Category', value: CATEGORIES.find(c => c.id === selectedCat)?.name },
              { label: 'Title', value: title },
              { label: 'Description', value: description },
              { label: 'Location', value: locationName },
              { label: 'Pincode', value: pincode },
              { label: 'Safety Hazard', value: isSafetyHazard ? '🚨 YES — Critical' : 'No' },
              { label: 'Est. Priority', value: calculatePriorityScore({
                categorySeverity: CATEGORIES.find(c => c.id === selectedCat)?.severityScore || 3.0,
                isSafetyHazard,
              }).toFixed(1) + '/5.0' },
              { label: 'SLA', value: (CATEGORIES.find(c => c.id === selectedCat)?.slaHours || 48) + ' hours' },
            ].map((item, idx) => (
              <View key={idx} style={styles.reviewRow}>
                <Text style={styles.reviewLabel}>{item.label}</Text>
                <Text style={styles.reviewValue}>{item.value}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Footer Buttons */}
      <View style={styles.footer}>
        {step > 0 && (
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => setStep(step - 1)}
            activeOpacity={0.8}
          >
            <Text style={styles.backBtnText}>← Back</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.nextBtn, !canProceed() && styles.nextBtnDisabled]}
          onPress={() => {
            if (step < 3) setStep(step + 1);
            else handleSubmit();
          }}
          disabled={!canProceed()}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={canProceed() ? [COLORS.primary, COLORS.primaryContainer] : ['#CBD5E1', '#CBD5E1']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.nextBtnGradient}
          >
            <Text style={[styles.nextBtnText, !canProceed() && { color: COLORS.textLow }]}>
              {step === 3 ? 'Submit Report' : 'Continue →'}
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  progressHeader: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
  },
  cancelBtn: {
    position: 'absolute',
    top: 14,
    right: 16,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  progressTitle: {
    color: COLORS.textOnPrimary,
    fontSize: 18,
    ...FONTS.headlineBold,
    marginBottom: 16,
  },
  stepsRow: { flexDirection: 'row', alignItems: 'center' },
  stepItem: { flexDirection: 'row', alignItems: 'center' },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepDotActive: { backgroundColor: COLORS.lime },
  stepDotText: { fontSize: 11, color: 'rgba(255,255,255,0.5)', ...FONTS.captionBold },
  stepDotTextActive: { color: COLORS.primary },
  stepLabel: { fontSize: 10, color: 'rgba(255,255,255,0.4)', marginLeft: 4, marginRight: 8 },
  stepLabelActive: { color: COLORS.lime, ...FONTS.titleBold },
  stepLine: { width: 16, height: 2, backgroundColor: 'rgba(255,255,255,0.15)', marginRight: 8 },
  stepLineActive: { backgroundColor: COLORS.lime },
  body: { flex: 1 },
  bodyContent: { padding: 16, paddingBottom: 30 },
  fieldLabel: {
    fontSize: 12,
    color: COLORS.textLow,
    ...FONTS.captionBold,
    marginBottom: 8,
    marginTop: 4,
  },
  textInput: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.slateBorder,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.textHigh,
    ...FONTS.bodyMedium,
  },
  textArea: { minHeight: 100, textAlignVertical: 'top' },
  charCount: { fontSize: 10, color: COLORS.textLow, textAlign: 'right', marginTop: 4, marginBottom: 12 },
  inputWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.slateBorder,
    paddingHorizontal: 12,
    gap: 8,
  },
  textInputFlat: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.textHigh,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  catCard: {
    width: '31%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.slateBorder,
    position: 'relative',
    ...SHADOWS.card,
  },
  catCardActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '08' },
  catName: { fontSize: 11, color: COLORS.textHigh, ...FONTS.titleBold, textAlign: 'center', marginTop: 6 },
  catNameActive: { color: COLORS.primary },
  catSla: { fontSize: 9, color: COLORS.textLow, marginTop: 3 },
  catCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hazardToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.slateBorder,
    marginBottom: 16,
  },
  hazardToggleActive: { borderColor: COLORS.critical, backgroundColor: COLORS.criticalBg },
  hazardTitle: { fontSize: 13, color: COLORS.textHigh, ...FONTS.titleBold },
  hazardDesc: { fontSize: 11, color: COLORS.textLow, marginTop: 2 },
  toggleDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.slateBorder,
    backgroundColor: COLORS.surfaceDim,
  },
  toggleDotActive: { backgroundColor: COLORS.critical, borderColor: COLORS.critical },
  photoUploadBox: {
    borderWidth: 2,
    borderColor: COLORS.slateBorder,
    borderStyle: 'dashed',
    borderRadius: RADIUS.lg,
    paddingVertical: 28,
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceAlt,
  },
  photoUploadText: { fontSize: 14, color: COLORS.textHigh, ...FONTS.titleBold },
  photoUploadHint: { fontSize: 11, color: COLORS.textLow },
  gpsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.infoBg,
    padding: 12,
    borderRadius: RADIUS.md,
    marginTop: 16,
    borderWidth: 1,
    borderColor: COLORS.infoBorder,
  },
  gpsText: { fontSize: 12, color: COLORS.info, ...FONTS.bodyMedium },
  reviewSectionTitle: { fontSize: 18, color: COLORS.textHigh, ...FONTS.headlineBold, marginBottom: 16 },
  reviewRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceDim,
  },
  reviewLabel: { width: 110, fontSize: 12, color: COLORS.textLow, ...FONTS.captionBold },
  reviewValue: { flex: 1, fontSize: 13, color: COLORS.textHigh, ...FONTS.bodyMedium },
  footer: {
    flexDirection: 'row',
    padding: 16,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.slateBorder,
    backgroundColor: COLORS.surface,
  },
  backBtn: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.slateBorder,
    justifyContent: 'center',
  },
  backBtnText: { fontSize: 14, color: COLORS.textMid, ...FONTS.titleBold },
  nextBtn: { flex: 1, borderRadius: RADIUS.md, overflow: 'hidden' },
  nextBtnDisabled: { opacity: 0.6 },
  nextBtnGradient: { paddingVertical: 14, alignItems: 'center', borderRadius: RADIUS.md },
  nextBtnText: { color: COLORS.textOnPrimary, fontSize: 15, ...FONTS.headlineBold },
});
