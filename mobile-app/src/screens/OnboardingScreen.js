import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Image, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import OptionPicker from '../components/OptionPicker';
import { INDIAN_STATES, JHARKHAND_DISTRICTS } from '../shared/constants';
import { isValidMobileNumber, isValidPincode } from '../utils/validation';
import { api } from '../services/api';
import { useI18n } from '../i18n/LanguageContext';

// Real phone-OTP auth: the backend generates/validates a 6-digit OTP and issues
// a JWT. Identity is never constructed on the device — it comes from the server.
export default function OnboardingScreen({
  onAuthSuccess,
  detectedPincode = null,
  locationStatus = 'idle',
  locationError = null,
  onRetryLocation = null,
  onOpenSettings = null,
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState('signup'); // signup | login
  const [step, setStep] = useState(1); // 1: details, 2: OTP
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pincode, setPincode] = useState('');
  // District/state are ASKED at signup (never assumed from pincode).
  const [district, setDistrict] = useState('');
  const [state, setState] = useState('');
  const [pickerOpen, setPickerOpen] = useState(null); // 'district' | 'state' | null
  const [otp, setOtp] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [countdown, setCountdown] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    if (detectedPincode && !pincode) setPincode(detectedPincode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detectedPincode]);

  useEffect(() => () => clearInterval(timerRef.current), []);

  const startCountdown = (seconds) => {
    setCountdown(seconds);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  };

  const validateDetails = () => {
    const errs = {};
    if (mode === 'signup') {
      if (!name.trim()) errs.name = t('auth.nameRequired');
      if (!district) errs.district = t('auth.districtRequired');
      if (!state) errs.state = t('auth.stateRequired');
    }
    if (!isValidMobileNumber(phone)) errs.phone = t('auth.invalidPhone');
    if (mode === 'signup' && !isValidPincode(pincode)) errs.pincode = t('auth.invalidPincode');
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleRequestOtp = async () => {
    setFormError('');
    if (!validateDetails()) return;
    setBusy(true);
    try {
      const res = await api.requestOtp(phone);
      setDemoOtp(res?.otpDemo || ''); // demo mode: server exposes the code
      setStep(2);
      const retryAfter = Number(res?.retryAfter) > 0 ? Number(res.retryAfter) : 30;
      startCountdown(retryAfter);
    } catch (err) {
      const retryAfter = Number(err?.retryAfter) > 0 ? Number(err.retryAfter) : 0;
      setFormError(err.message || t('auth.requestFailed'));
      if (retryAfter > 0) startCountdown(retryAfter);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setFormError('');
    if (!otp.trim()) {
      setErrors({ otp: t('auth.otpRequired') });
      return;
    }
    setBusy(true);
    try {
      const res = await api.verifyOtp(phone, otp.trim(), {
        name: mode === 'signup' ? name : undefined,
        pincode: mode === 'signup' ? pincode : undefined,
        district: mode === 'signup' ? district : undefined,
        state: mode === 'signup' ? state : undefined,
      });
      if (res && res.token && res.user) {
        onAuthSuccess(res.token, res.user);
      }
    } catch (err) {
      // Prefer the server's precise reason (expired / too many attempts / used)
      // over a generic message — it tells the user exactly what to do next.
      setFormError(err.message || t('auth.verifyFailed'));
      if (err.message) {
        setErrors({});
      } else {
        setErrors({ otp: t('auth.otpIncorrect') });
      }
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next) => {
    setMode(next);
    setStep(1);
    setErrors({});
    setFormError('');
    setOtp('');
    setDemoOtp('');
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Indian Tricolor Bar */}
      <View style={styles.tricolor}>
        <View style={[styles.triStripe, { backgroundColor: COLORS.flagSaffron }]} />
        <View style={[styles.triStripe, { backgroundColor: COLORS.flagWhite }]} />
        <View style={[styles.triStripe, { backgroundColor: COLORS.flagGreen }]} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.brandSection}>
          <View style={styles.logoCircle}>
            <Icon name="account_balance" size={36} color={COLORS.primary} />
          </View>
          <Text style={styles.appName}>ForCivic</Text>
          <Text style={styles.tagline}>{t('app.tagline')}</Text>
        </View>

        <View style={[styles.loginCard, SHADOWS.card]}>
          {/* Mode switcher */}
          <View style={styles.modeRow}>
            {['signup', 'login'].map((m) => (
              <TouchableOpacity
                key={m}
                style={[styles.modeTab, mode === m && styles.modeTabActive]}
                onPress={() => switchMode(m)}
              >
                <Text style={[styles.modeTabText, mode === m && styles.modeTabTextActive]}>
                  {m === 'signup' ? t('auth.createAccount') : t('auth.login')}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {step === 1 && (
            <>
              {mode === 'signup' && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{t('auth.fullName')}</Text>
                  <TextInput
                    style={[styles.input, errors.name && styles.inputError]}
                    placeholder={t('auth.enterNameHint')}
                    placeholderTextColor={COLORS.outline + '80'}
                    value={name}
                    onChangeText={(v) => {
                      setName(v);
                      if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                    }}
                    maxLength={80}
                  />
                  {errors.name ? <Text style={styles.errorText}>{errors.name}</Text> : null}
                </View>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{t('auth.mobileNumber')}</Text>
                <View style={[styles.phoneRow, errors.phone && styles.inputError]}>
                  <Text style={styles.countryCode}>+91</Text>
                  <TextInput
                    style={styles.phoneInput}
                    placeholder={t('auth.enterMobileHint')}
                    placeholderTextColor={COLORS.outline + '80'}
                    value={phone}
                    onChangeText={(v) => {
                      setPhone(v.replace(/\D/g, '').slice(0, 10));
                      if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
                    }}
                    keyboardType="phone-pad"
                    maxLength={10}
                    editable={!busy}
                  />
                </View>
                {errors.phone ? <Text style={styles.errorText}>{errors.phone}</Text> : null}
              </View>

              {mode === 'signup' && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{t('auth.pincode')}</Text>
                  <TextInput
                    style={[styles.input, errors.pincode && styles.inputError]}
                    placeholder={t('auth.enterPincodeHint')}
                    placeholderTextColor={COLORS.outline + '80'}
                    value={pincode}
                    onChangeText={(v) => {
                      setPincode(v.replace(/\D/g, '').slice(0, 6));
                      if (errors.pincode) setErrors((p) => ({ ...p, pincode: undefined }));
                    }}
                    keyboardType="numeric"
                    maxLength={6}
                  />
                  {errors.pincode ? <Text style={styles.errorText}>{errors.pincode}</Text> : null}
                </View>
              )}

              {mode === 'signup' && (
                <>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>{t('auth.district')}</Text>
                    <TouchableOpacity
                      style={[styles.selectField, errors.district && styles.inputError]}
                      onPress={() => setPickerOpen('district')}
                      activeOpacity={0.7}
                    >
                      <Text style={district ? styles.selectText : styles.selectPlaceholder}>
                        {district || t('auth.selectDistrict')}
                      </Text>
                      <Icon name="arrow_drop_down" size={20} color={COLORS.onSurfaceVariant} />
                    </TouchableOpacity>
                    {errors.district ? <Text style={styles.errorText}>{errors.district}</Text> : null}
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>{t('auth.state')}</Text>
                    <TouchableOpacity
                      style={[styles.selectField, errors.state && styles.inputError]}
                      onPress={() => setPickerOpen('state')}
                      activeOpacity={0.7}
                    >
                      <Text style={state ? styles.selectText : styles.selectPlaceholder}>
                        {state || t('auth.selectState')}
                      </Text>
                      <Icon name="arrow_drop_down" size={20} color={COLORS.onSurfaceVariant} />
                    </TouchableOpacity>
                    {errors.state ? <Text style={styles.errorText}>{errors.state}</Text> : null}
                  </View>
                </>
              )}

              {/* Location status */}
              {(locationStatus === 'requesting' || locationStatus === 'granted' || locationError) && (
                <View style={styles.locationBox}>
                  <Icon
                    name={locationError ? 'gps_off' : 'gps_fixed'}
                    size={16}
                    color={locationError ? COLORS.error : COLORS.secondary}
                  />
                  <View style={styles.locationBoxBody}>
                    <Text style={styles.locationBoxText}>
                      {locationError
                        ? locationError.message || t('auth.enterPincodeHint')
                        : locationStatus === 'requesting'
                        ? t('home.detectingLocation')
                        : detectedPincode
                        ? `Area detected: ${detectedPincode}`
                        : t('report.locationStatusDetect')}
                    </Text>
                    {locationError && (
                      <View style={styles.locationBoxActions}>
                        {onRetryLocation && (
                          <TouchableOpacity onPress={onRetryLocation} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Text style={styles.locationAction}>{t('common.retry')}</Text>
                          </TouchableOpacity>
                        )}
                        {locationStatus === 'permanently_denied' && onOpenSettings && (
                          <TouchableOpacity onPress={onOpenSettings} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Text style={styles.locationAction}>Open Settings</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                </View>
              )}

              {formError ? <Text style={styles.formError}>{formError}</Text> : null}

              <TouchableOpacity
                style={[styles.primaryBtn, busy && styles.btnDisabled]}
                onPress={handleRequestOtp}
                disabled={busy}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>{busy ? t('auth.sending') : t('auth.requestOtp')}</Text>
                {!busy && <Icon name="arrow_forward" size={18} color={COLORS.onPrimary} />}
              </TouchableOpacity>

              <Text style={styles.otpInfo}>{t('auth.otpInfo')}</Text>
            </>
          )}

          {step === 2 && (
            <>
              <Text style={styles.otpTitle}>
                {t('auth.otpSentTo')} +91 {phone}
              </Text>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>OTP</Text>
                <TextInput
                  style={[styles.input, errors.otp && styles.inputError, styles.otpInput]}
                  placeholder={t('auth.otpPlaceholder')}
                  placeholderTextColor={COLORS.outline + '80'}
                  value={otp}
                  onChangeText={(v) => {
                    setOtp(v.replace(/\D/g, '').slice(0, 6));
                    if (errors.otp) setErrors((p) => ({ ...p, otp: undefined }));
                  }}
                  keyboardType="number-pad"
                  maxLength={6}
                  autoFocus
                  editable={!busy}
                />
                {errors.otp ? <Text style={styles.errorText}>{errors.otp}</Text> : null}
              </View>

              {demoOtp ? (
                <View style={styles.demoOtpBox}>
                  <Text style={styles.demoOtpLabel}>{t('auth.demoOtpLabel')}</Text>
                  <Text style={styles.demoOtpCode} selectable>{demoOtp}</Text>
                  <Text style={styles.demoOtpHint}>{t('auth.demoOtpHint')}</Text>
                </View>
              ) : null}

              {formError ? <Text style={styles.formError}>{formError}</Text> : null}

              <TouchableOpacity
                style={[styles.primaryBtn, busy && styles.btnDisabled]}
                onPress={handleVerifyOtp}
                disabled={busy}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>{busy ? t('auth.verifying') : t('auth.verifyOtp')}</Text>
                {!busy && <Icon name="check" size={18} color={COLORS.onPrimary} />}
              </TouchableOpacity>

              <View style={styles.resendRow}>
                {countdown > 0 ? (
                  <Text style={styles.resendHint}>Resend in {countdown}s</Text>
                ) : (
                  <TouchableOpacity onPress={handleRequestOtp} disabled={busy}>
                    <Text style={styles.resendBtn}>{t('auth.resendOtp')}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => {
                    setStep(1);
                    setOtp('');
                    setFormError('');
                  }}
                  disabled={busy}
                >
                  <Text style={styles.resendBtn}>{t('auth.backToLogin')}</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {/* Trust Indicator */}
          <View style={styles.trustSection}>
            <View style={styles.trustIcon}>
              <Icon name="verified_user" size={18} color={COLORS.secondary} />
            </View>
            <View style={styles.trustContent}>
              <Text style={styles.trustTitle}>{t('auth.governmentIdentity')}</Text>
              <Text style={styles.trustDesc}>{t('auth.govDesc')}</Text>
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.footerLinks}>
            <Text style={styles.footerLink}>{t('auth.terms')}</Text>
            <View style={styles.footerDot} />
            <Text style={styles.footerLink}>{t('auth.privacy')}</Text>
          </View>
          <View style={styles.footerSecure}>
            <Icon name="lock" size={14} color={COLORS.onSurfaceVariant} />
            <Text style={styles.footerSecureText}>{t('app.secureGateway')}</Text>
          </View>
        </View>
      </ScrollView>

      <OptionPicker
        visible={pickerOpen === 'district'}
        title={t('auth.selectDistrict')}
        options={JHARKHAND_DISTRICTS}
        selected={district}
        onSelect={(v) => {
          setDistrict(v);
          if (errors.district) setErrors((p) => ({ ...p, district: undefined }));
        }}
        onClose={() => setPickerOpen(null)}
      />
      <OptionPicker
        visible={pickerOpen === 'state'}
        title={t('auth.selectState')}
        options={INDIAN_STATES}
        selected={state}
        onSelect={(v) => {
          setState(v);
          if (errors.state) setErrors((p) => ({ ...p, state: undefined }));
        }}
        onClose={() => setPickerOpen(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  tricolor: { flexDirection: 'row', height: 4 },
  triStripe: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    paddingTop: 40,
    paddingBottom: 24,
  },
  brandSection: { alignItems: 'center', marginBottom: 24 },
  logoCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: COLORS.primaryFixed,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  appName: { ...FONTS.headlineLgMobile, color: COLORS.primary },
  tagline: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, textAlign: 'center', maxWidth: 280, marginTop: 4 },
  loginCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    padding: 24,
    gap: 14,
  },
  modeRow: { flexDirection: 'row', backgroundColor: COLORS.surfaceContainerLow, borderRadius: RADIUS.xl, padding: 4, gap: 4 },
  modeTab: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.lg, alignItems: 'center' },
  modeTabActive: { backgroundColor: COLORS.primary },
  modeTabText: { ...FONTS.labelLg, color: COLORS.onSurfaceVariant },
  modeTabTextActive: { color: COLORS.onPrimary },
  fieldGroup: { gap: 6 },
  fieldLabel: { ...FONTS.labelLg, color: COLORS.onSurface, paddingLeft: 4 },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  countryCode: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, paddingLeft: 12, paddingRight: 4 },
  phoneInput: { flex: 1, ...FONTS.bodyLg, color: COLORS.onSurface, paddingVertical: 12, paddingHorizontal: 8 },
  input: {
    ...FONTS.bodyLg,
    color: COLORS.onSurface,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  otpInput: { textAlign: 'center', fontSize: 24, letterSpacing: 12, fontWeight: '700' },
  selectField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  selectText: { ...FONTS.bodyLg, color: COLORS.onSurface },
  selectPlaceholder: { ...FONTS.bodyLg, color: COLORS.outline },
  inputError: { borderColor: COLORS.error },
  errorText: { ...FONTS.labelSm, color: COLORS.error, paddingLeft: 4 },
  formError: { ...FONTS.labelMd, color: COLORS.error, textAlign: 'center' },
  otpTitle: { ...FONTS.bodyLg, color: COLORS.onSurface, textAlign: 'center' },
  resendRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  resendHint: { ...FONTS.labelMd, color: COLORS.outline },
  resendBtn: { ...FONTS.labelLg, color: COLORS.primary, fontWeight: '600' },
  locationBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.surfaceContainerLow,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant + '80',
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  locationBoxBody: { flex: 1, gap: 4 },
  locationBoxText: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, lineHeight: 16 },
  locationBoxActions: { flexDirection: 'row', gap: 16 },
  locationAction: { ...FONTS.labelMd, color: COLORS.primary, fontWeight: '600' },
  primaryBtn: {
    height: 48,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary },
  otpInfo: { ...FONTS.labelSm, color: COLORS.outline, textAlign: 'center' },
  demoOtpBox: {
    marginTop: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.primary + '40',
    backgroundColor: COLORS.primary + '0D',
    padding: 14,
    alignItems: 'center',
    gap: 2,
  },
  demoOtpLabel: { ...FONTS.labelSm, color: COLORS.primary, textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: '700' },
  demoOtpCode: { ...FONTS.headlineSm, color: COLORS.onSurface, letterSpacing: 4, fontWeight: '800' },
  demoOtpHint: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, textAlign: 'center' },
  trustSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 8,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.outlineVariant + '50',
  },
  trustIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.secondary + '18',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustContent: { flex: 1, gap: 2 },
  trustTitle: { ...FONTS.labelMd, color: COLORS.onSurface, fontWeight: '600', textTransform: 'uppercase' },
  trustDesc: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, lineHeight: 16 },
  footer: { alignItems: 'center', marginTop: 20, gap: 8 },
  footerLinks: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  footerLink: { ...FONTS.labelMd, color: COLORS.primary },
  footerDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: COLORS.outlineVariant },
  footerSecure: { flexDirection: 'row', alignItems: 'center', gap: 4, opacity: 0.6 },
  footerSecureText: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant },
});
