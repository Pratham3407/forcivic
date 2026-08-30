import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Image, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import OptionPicker from '../components/OptionPicker';
import { INDIAN_STATES } from '../shared/constants';
import { isValidMobileNumber, isValidPincode } from '../utils/validation';
import { api } from '../services/api';
import { getCitiesCached } from '../utils/cityCache';
import { useI18n } from '../i18n/LanguageContext';

// Real phone-OTP auth: the backend generates/validates a 6-digit OTP and issues
// a JWT. Identity is never constructed on the device — it comes from the server.
//
// Signup flow (step 1 → 3): details (name + phone) → LOCATION (auto GPS detect
// via the backend reverse-geocoding proxy, confirmed or corrected manually,
// with a pincode lookup as fallback) → OTP. The backend re-validates the
// pincode and stores canonical state/city/district — the app never ships an
// arbitrary pairing.
export default function OnboardingScreen({
  onAuthSuccess,
  detectedPincode = null,
  locationStatus = 'idle',
  locationError = null,
  coordinates = null,
  onRetryLocation = null,
  onOpenSettings = null,
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState('signup'); // signup | login
  const [step, setStep] = useState(1); // signup: 1 details, 2 location, 3 OTP; login: 1 details, 2 OTP
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [otpExpiryMinutes, setOtpExpiryMinutes] = useState(5);
  const timerRef = useRef(null);

  // ---- Location step (signup) ----
  // locMode: 'auto' (GPS detect + confirm) | 'manual' (state→city→pincode)
  const [locMode, setLocMode] = useState('auto');
  // Confirmed location — sent to verify-otp. Server re-validates the pincode.
  const [locResult, setLocResult] = useState(null); // { pincode, state, city, district, latitude, longitude }
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState('');
  const [lookupCode, setLookupCode] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  // Manual fields
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [cityOptions, setCityOptions] = useState([]);
  const [cityLoading, setCityLoading] = useState(false);
  const [cityLoadError, setCityLoadError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(null); // 'city' | 'state' | null

  useEffect(() => () => clearInterval(timerRef.current), []);

  // Auto-detect once: when the location step is reached and GPS coordinates are
  // available, ask the backend to reverse-geocode them into a full location.
  // Denied/absent GPS never blocks signup — the pincode fallback is always there.
  useEffect(() => {
    if (mode !== 'signup' || step !== 2 || locMode !== 'auto' || locResult || detecting) return;
    if (!coordinates) return;
    let cancelled = false;
    setDetecting(true);
    setDetectError('');
    api
      .reverseGeocode(coordinates.latitude, coordinates.longitude)
      .then((res) => {
        if (cancelled || !res) return;
        // A confirmed location needs pincode + state + city: anything less would
        // fail the backend's canonical validation later, so surface it now and
        // prefill the pincode so the user can fix it with one Lookup tap.
        if (res.pincode && res.state && res.city) {
          setLocResult({
            pincode: res.pincode,
            state: res.state,
            city: res.city,
            district: res.district || res.city,
            latitude: res.latitude ?? coordinates.latitude,
            longitude: res.longitude ?? coordinates.longitude,
          });
        } else {
          setDetectError(t('auth.locationDetectFailed'));
          setLookupCode(res.pincode || detectedPincode || '');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setDetectError(t('auth.locationDetectFailed'));
        if (detectedPincode) setLookupCode(detectedPincode);
      })
      .finally(() => {
        if (!cancelled) setDetecting(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, step, locMode, locResult, detecting, coordinates]);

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

  const openCityPicker = async () => {
    setCityLoadError('');
    if (!state) {
      setErrors((p) => ({ ...p, city: t('auth.selectStateFirst') }));
      return;
    }
    setPickerOpen('city');
    setCityLoading(true);
    setCityOptions([]);
    try {
      setCityOptions(await getCitiesCached(state));
    } catch {
      setCityLoadError(t('auth.cityLoadFailed'));
    } finally {
      setCityLoading(false);
    }
  };

  const validateDetails = () => {
    const errs = {};
    if (mode === 'signup' && !name.trim()) errs.name = t('auth.nameRequired');
    if (!isValidMobileNumber(phone)) errs.phone = t('auth.invalidPhone');
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateManualLocation = () => {
    const errs = {};
    if (!state) errs.state = t('auth.stateRequired');
    if (!city) errs.city = t('auth.cityRequired');
    if (!isValidPincode(lookupCode)) errs.lookupCode = t('auth.invalidPincode');
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleRequestOtp = async ({ fromStep } = {}) => {
    setFormError('');
    if (step === 1 && !validateDetails()) return;
    if (mode === 'signup' && step === 2 && !locResult) {
      setErrors({ location: t('auth.locationRequired') });
      return;
    }
    setBusy(true);
    try {
      const res = await api.requestOtp(phone);
      setDemoOtp(res?.otpDemo || ''); // demo mode: server exposes the code
      if (Number(res?.expiresInMinutes) > 0) setOtpExpiryMinutes(Number(res.expiresInMinutes));
      const next = fromStep || (mode === 'signup' ? 3 : 2);
      setStep(next);
      const retryAfter = Number(res?.retryAfter) > 0 ? Number(res.retryAfter) : 30;
      startCountdown(retryAfter);
    } catch (err) {
      const retryAfter = Number(err?.retryAfter) > 0 ? Number(err.retryAfter) : 0;
      // Prefer precise, localized guidance over a raw server message: tell the
      // user exactly how long to wait (RATE_LIMITED/TOO_MANY_REQUESTS carry a
      // retryAfter), or distinguish a network failure from a server response.
      if (!err.status) {
        setFormError(t('auth.serverUnreachable'));
      } else if (err.code === 'RATE_LIMITED') {
        setFormError(retryAfter > 0 ? t('auth.otpTooFast', { seconds: retryAfter }) : t('auth.otpTooFast', { seconds: 0 }));
      } else if (err.code === 'TOO_MANY_REQUESTS') {
        setFormError(retryAfter > 0 ? t('auth.otpTooMany', { seconds: retryAfter }) : t('auth.otpTooMany', { seconds: 0 }));
      } else {
        setFormError(err.message || t('auth.requestFailed'));
      }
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
        pincode: mode === 'signup' ? locResult?.pincode : undefined,
        state: mode === 'signup' ? locResult?.state : undefined,
        city: mode === 'signup' ? locResult?.city : undefined,
        latitude: mode === 'signup' ? locResult?.latitude : undefined,
        longitude: mode === 'signup' ? locResult?.longitude : undefined,
      });
      if (res && res.token && res.user) {
        onAuthSuccess(res.token, res.user);
      }
    } catch (err) {
      // Prefer precise, localized guidance over a generic message: surface how
      // many attempts remain, or the exact terminal reason (expired / used /
      // too many attempts) so the user knows what to do next.
      if (err.code === 'INVALID_OTP' && Number(err.attemptsLeft) >= 0) {
        setFormError(t('auth.otpIncorrectAttempts', { attempts: err.attemptsLeft }));
      } else if (err.code === 'OTP_EXPIRED') {
        setFormError(t('auth.otpExpired'));
      } else if (err.code === 'ATTEMPTS_EXCEEDED') {
        setFormError(t('auth.otpAttemptsExceeded'));
      } else if (err.code === 'OTP_USED') {
        setFormError(t('auth.otpUsed'));
      } else {
        setFormError(err.message || t('auth.verifyFailed'));
      }
      setErrors({});
    } finally {
      setBusy(false);
    }
  };

  // Pincode fallback: India Post lookup resolves pincode → state/city/district.
  const handlePincodeLookup = async () => {
    setLookupError('');
    if (!isValidPincode(lookupCode)) {
      setErrors({ lookupCode: t('auth.invalidPincode') });
      return;
    }
    setLookupBusy(true);
    try {
      const res = await api.lookupPincode(lookupCode.trim());
      setLocResult({
        pincode: res.pincode,
        state: res.state,
        city: res.city,
        district: res.district,
        latitude: undefined,
        longitude: undefined,
      });
      setErrors((p) => ({ ...p, lookupCode: undefined }));
    } catch (err) {
      setLookupError(err?.code === 'PINCODE_NOT_FOUND' ? t('auth.pincodeNotFound') : t('auth.pincodeLookupFailed'));
    } finally {
      setLookupBusy(false);
    }
  };

  const confirmManualLocation = () => {
    if (!validateManualLocation()) return;
    setLocResult({ pincode: lookupCode.trim(), state, city, district: city, latitude: undefined, longitude: undefined });
  };

  const switchMode = (next) => {
    setMode(next);
    setStep(1);
    setErrors({});
    setFormError('');
    setOtp('');
    setDemoOtp('');
    setLocResult(null);
    setLocMode('auto');
    setLookupCode('');
    setLookupError('');
    setDetectError('');
    setState('');
    setCity('');
    setCityOptions([]);
    // The request countdown/expiry belong to the previous mode's number — clear
    // them when switching so a login rate-limit can never disable signup.
    setCountdown(0);
    setOtpExpiryMinutes(5);
    clearInterval(timerRef.current);
  };

  const goBackToLocation = () => {
    setStep(2);
    setOtp('');
    setFormError('');
  };

  // Signup: step 3 → location, step 2 → details. Login: step 2 → details.
  // Back navigation always preserves everything already entered — only the
  // current step's transient state is cleared.
  const handleStepBack = () => {
    if (mode === 'signup' && step === 3) {
      goBackToLocation();
      return;
    }
    setStep(Math.max(1, step - 1));
    setOtp('');
    setFormError('');
  };

  // Auto mode: forget the detected result so the detect effect re-runs.
  const redetect = () => {
    setLocResult(null);
    setDetectError('');
    setLookupError('');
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
          <Text style={styles.appName}>ForLok</Text>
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
            <View style={styles.cardHeading}>
              <Text style={styles.cardHeadingTitle}>
                {mode === 'login' ? t('auth.welcomeBack') : t('auth.newAccount')}
              </Text>
              <Text style={styles.cardHeadingSub}>
                {mode === 'login' ? t('auth.welcomeBackSub') : t('auth.newAccountSub')}
              </Text>
            </View>
          )}

          {step > 1 && (
            <View style={styles.stepHeader}>
              <TouchableOpacity
                style={styles.backBtn}
                onPress={handleStepBack}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                activeOpacity={0.7}
              >
                <Icon name="arrow_back" size={18} color={COLORS.primary} />
                <Text style={styles.backLabel}>{t('common.back')}</Text>
              </TouchableOpacity>
              <Text style={styles.stepCounter}>
                {t('auth.stepOf', { step, total: mode === 'signup' ? 3 : 2 })}
              </Text>
            </View>
          )}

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

              {formError ? <Text style={styles.formError}>{formError}</Text> : null}

              <TouchableOpacity
                style={[styles.primaryBtn, (busy || countdown > 0) && styles.btnDisabled]}
                onPress={() => (mode === 'signup' ? setStep(2) : handleRequestOtp({ fromStep: 2 }))}
                disabled={busy || countdown > 0}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>
                  {mode === 'signup'
                    ? t('common.next')
                    : countdown > 0
                    ? t('auth.resendIn', { seconds: countdown })
                    : busy
                    ? t('auth.sending')
                    : t('auth.requestOtp')}
                </Text>
                {!busy && countdown === 0 && <Icon name="arrow_forward" size={18} color={COLORS.onPrimary} />}
              </TouchableOpacity>

              {mode === 'signup' ? (
                <Text style={styles.otpInfo}>{t('auth.locationStepHint')}</Text>
              ) : (
                <Text style={styles.otpInfo}>{t('auth.otpInfo')}</Text>
              )}
            </>
          )}

          {step === 2 && mode === 'signup' && (
            <>
              <Text style={styles.otpTitle}>{t('auth.locationStepTitle')}</Text>

              {errors.location ? <Text style={styles.errorText}>{errors.location}</Text> : null}

              {locMode === 'auto' ? (
                <>
                  {/* Auto-detect result / progress / failure */}
                  {detecting && (
                    <View style={styles.locationBox}>
                      <Icon name="gps_fixed" size={16} color={COLORS.secondary} />
                      <View style={styles.locationBoxBody}>
                        <Text style={styles.locationBoxText}>{t('auth.detectingLocation')}</Text>
                      </View>
                    </View>
                  )}

                  {!detecting && locResult && (
                    <View style={[styles.locationBox, styles.locationBoxConfirmed]}>
                      <Icon name="check_circle" size={18} color={COLORS.success} />
                      <View style={styles.locationBoxBody}>
                        <Text style={styles.locationConfirmedTitle}>{t('auth.locationDetected')}</Text>
                        <Text style={styles.locationConfirmedText}>
                          {[locResult.city, locResult.state].filter(Boolean).join(', ')}
                          {locResult.pincode ? ` · ${locResult.pincode}` : ''}
                        </Text>
                        <TouchableOpacity onPress={redetect} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                          <Text style={styles.locationAction}>{t('auth.detectAgain')}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {!detecting && !locResult && detectError && (
                    <View style={styles.locationBox}>
                      <Icon name="gps_off" size={16} color={COLORS.error} />
                      <View style={styles.locationBoxBody}>
                        <Text style={styles.locationBoxText}>{detectError}</Text>
                      </View>
                    </View>
                  )}

                  {!detecting && !locResult && !detectError && !locationError && (
                    <View style={styles.locationBox}>
                      <Icon name="gps_fixed" size={16} color={COLORS.secondary} />
                      <View style={styles.locationBoxBody}>
                        <Text style={styles.locationBoxText}>{t('auth.detectingLocation')}</Text>
                        <Text style={styles.locationBoxText}>{t('auth.locationFallbackHint')}</Text>
                      </View>
                    </View>
                  )}

                  {!detecting && !locResult && locationError && (
                    <View style={styles.locationBox}>
                      <Icon name="gps_off" size={16} color={COLORS.error} />
                      <View style={styles.locationBoxBody}>
                        <Text style={styles.locationBoxText}>{locationError.message || t('auth.locationDeniedHint')}</Text>
                        <Text style={styles.locationBoxText}>{t('auth.locationDeniedHint')}</Text>
                        <View style={styles.locationBoxActions}>
                          {onRetryLocation && (
                            <TouchableOpacity onPress={onRetryLocation} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                              <Text style={styles.locationAction}>{t('common.retry')}</Text>
                            </TouchableOpacity>
                          )}
                          {locationStatus === 'permanently_denied' && onOpenSettings && (
                            <TouchableOpacity onPress={onOpenSettings} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                              <Text style={styles.locationAction}>{t('auth.openSettings')}</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    </View>
                  )}

                  {/* Pincode fallback — never blocks signup */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>{t('auth.pincode')}</Text>
                    <View style={[styles.phoneRow, errors.lookupCode && styles.inputError]}>
                      <TextInput
                        style={styles.phoneInput}
                        placeholder={t('auth.enterPincodeHint')}
                        placeholderTextColor={COLORS.outline + '80'}
                        value={lookupCode}
                        onChangeText={(v) => {
                          setLookupCode(v.replace(/\D/g, '').slice(0, 6));
                          if (errors.lookupCode) setErrors((p) => ({ ...p, lookupCode: undefined }));
                          if (lookupError) setLookupError('');
                        }}
                        keyboardType="numeric"
                        maxLength={6}
                      />
                      <TouchableOpacity
                        style={[styles.inlineBtn, lookupBusy && styles.btnDisabled]}
                        onPress={handlePincodeLookup}
                        disabled={lookupBusy}
                      >
                        <Text style={styles.inlineBtnText}>{lookupBusy ? t('common.loading') : t('auth.lookupPincode')}</Text>
                      </TouchableOpacity>
                    </View>
                    {lookupError ? <Text style={styles.errorText}>{lookupError}</Text> : null}
                    {errors.lookupCode ? <Text style={styles.errorText}>{errors.lookupCode}</Text> : null}
                  </View>

                  <View style={styles.locationBoxActions}>
                    <TouchableOpacity
                      style={[styles.primaryBtn, styles.btnFlex, busy && styles.btnDisabled]}
                      onPress={() => handleRequestOtp({ fromStep: 3 })}
                      disabled={busy || (!locResult && !detecting)}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.primaryBtnText}>
                        {busy ? t('auth.sending') : t('auth.confirmLocation')}
                      </Text>
                      {!busy && <Icon name="check" size={18} color={COLORS.onPrimary} />}
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity style={styles.linkRow} onPress={() => setLocMode('manual')} activeOpacity={0.7}>
                    <Text style={styles.linkText}>{t('auth.changeManually')}</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.otpInfo}>{t('auth.manualLocationNote')}</Text>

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

                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>{t('auth.city')}</Text>
                    <TouchableOpacity
                      style={[styles.selectField, errors.city && styles.inputError]}
                      onPress={openCityPicker}
                      activeOpacity={0.7}
                    >
                      <Text style={city ? styles.selectText : styles.selectPlaceholder}>
                        {city || t('auth.selectCity')}
                      </Text>
                      <Icon name="arrow_drop_down" size={20} color={COLORS.onSurfaceVariant} />
                    </TouchableOpacity>
                    {cityLoadError ? <Text style={styles.errorText}>{cityLoadError}</Text> : null}
                    {errors.city ? <Text style={styles.errorText}>{errors.city}</Text> : null}
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>{t('auth.pincode')}</Text>
                    <TextInput
                      style={[styles.input, errors.lookupCode && styles.inputError]}
                      placeholder={t('auth.enterPincodeHint')}
                      placeholderTextColor={COLORS.outline + '80'}
                      value={lookupCode}
                      onChangeText={(v) => {
                        setLookupCode(v.replace(/\D/g, '').slice(0, 6));
                        if (errors.lookupCode) setErrors((p) => ({ ...p, lookupCode: undefined }));
                      }}
                      keyboardType="numeric"
                      maxLength={6}
                    />
                    {errors.lookupCode ? <Text style={styles.errorText}>{errors.lookupCode}</Text> : null}
                  </View>

                  <View style={styles.locationBoxActions}>
                    <TouchableOpacity
                      style={[styles.primaryBtn, styles.btnFlex, busy && styles.btnDisabled]}
                      onPress={confirmManualLocation}
                      disabled={busy}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.primaryBtnText}>{t('auth.confirmLocation')}</Text>
                      <Icon name="check" size={18} color={COLORS.onPrimary} />
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity style={styles.linkRow} onPress={() => setLocMode('auto')} activeOpacity={0.7}>
                    <Text style={styles.linkText}>{t('auth.detectAutomatically')}</Text>
                  </TouchableOpacity>
                </>
              )}

              {formError ? <Text style={styles.formError}>{formError}</Text> : null}
            </>
          )}

          {(step === 3 || (step === 2 && mode === 'login')) && (
            <>
              <Text style={styles.otpTitle}>
                {t('auth.otpSentTo')} +91 {phone}
              </Text>

              <Text style={styles.otpInfo}>{t('auth.otpExpiresIn', { minutes: otpExpiryMinutes })}</Text>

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
                style={[styles.primaryBtn, (busy || otp.trim().length !== 6) && styles.btnDisabled]}
                onPress={handleVerifyOtp}
                disabled={busy || otp.trim().length !== 6}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>{busy ? t('auth.verifying') : t('auth.verifyOtp')}</Text>
                {!busy && <Icon name="check" size={18} color={COLORS.onPrimary} />}
              </TouchableOpacity>

              <View style={styles.resendRow}>
                {countdown > 0 ? (
                  <Text style={styles.resendHint}>{t('auth.resendIn', { seconds: countdown })}</Text>
                ) : (
                  <TouchableOpacity onPress={() => handleRequestOtp({ fromStep: step })} disabled={busy}>
                    <Text style={styles.resendBtn}>{t('auth.resendOtp')}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => (mode === 'signup' ? goBackToLocation() : setStep(1))}
                  disabled={busy}
                >
                  <Text style={styles.resendBtn}>{mode === 'signup' ? t('auth.backToLocation') : t('common.back')}</Text>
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
        visible={pickerOpen === 'state'}
        title={t('auth.selectState')}
        options={INDIAN_STATES}
        selected={state}
        onSelect={(v) => {
          setState(v);
          setCity(''); // a city from another state must never remain selected
          setCityOptions([]);
          if (errors.state) setErrors((p) => ({ ...p, state: undefined }));
          if (errors.city) setErrors((p) => ({ ...p, city: undefined }));
        }}
        onClose={() => setPickerOpen(null)}
      />
      <OptionPicker
        visible={pickerOpen === 'city'}
        title={t('auth.selectCity')}
        options={cityOptions}
        selected={city}
        loading={cityLoading}
        loadingText={t('common.loading')}
        emptyText={cityLoadError || t('auth.cityLoadFailed')}
        onSelect={(v) => {
          setCity(v);
          if (errors.city) setErrors((p) => ({ ...p, city: undefined }));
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
  stepHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingRight: 8 },
  backLabel: { ...FONTS.labelLg, color: COLORS.primary, fontWeight: '600' },
  stepCounter: { ...FONTS.labelSm, color: COLORS.outline },
  modeTab: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.lg, alignItems: 'center' },
  modeTabActive: { backgroundColor: COLORS.primary },
  modeTabText: { ...FONTS.labelLg, color: COLORS.onSurfaceVariant },
  modeTabTextActive: { color: COLORS.onPrimary },
  cardHeading: { alignItems: 'center', gap: 2, paddingTop: 2 },
  cardHeadingTitle: { ...FONTS.headlineMd, color: COLORS.onSurface, textAlign: 'center' },
  cardHeadingSub: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, textAlign: 'center', maxWidth: 300 },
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
  locationBoxConfirmed: { backgroundColor: COLORS.success + '12', borderColor: COLORS.success + '60' },
  locationBoxBody: { flex: 1, gap: 4 },
  locationBoxText: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, lineHeight: 16 },
  locationConfirmedTitle: { ...FONTS.labelMd, color: COLORS.success, fontWeight: '700' },
  locationConfirmedText: { ...FONTS.bodyMd, color: COLORS.onSurface, fontWeight: '600' },
  locationBoxActions: { flexDirection: 'row', gap: 16 },
  locationAction: { ...FONTS.labelMd, color: COLORS.primary, fontWeight: '600' },
  inlineBtn: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
  },
  inlineBtnText: { ...FONTS.labelMd, color: COLORS.onPrimary, fontWeight: '600' },
  btnFlex: { flex: 1 },
  linkRow: { alignItems: 'center', paddingVertical: 2 },
  linkText: { ...FONTS.labelMd, color: COLORS.primary, fontWeight: '600' },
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