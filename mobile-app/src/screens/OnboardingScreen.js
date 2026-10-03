import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { COLORS as colors } from "../constants/colors";
import Icon from "../components/Icon";
import OptionPicker from "../components/OptionPicker";
import { INDIAN_STATES } from "../shared/constants";
import { isValidMobileNumber, isValidPincode } from "../utils/validation";
import { api } from "../services/api";
import { resolveTypedLocation } from "../services/geocode";
import { getCitiesCached } from "../utils/cityCache";
import { useI18n } from "../i18n/LanguageContext";

const DEV_OTP = "123456";

export default function OnboardingScreen({
  onAuthSuccess,
  sessionExpired = false,
  detectedPincode = null,
  locationStatus = "idle",
  locationError = null,
  coordinates = null,
  onRetryLocation = null,
  onOpenSettings = null,
}) {
  const { t } = useI18n();
  const styles = useMemo(() => createStyles(colors), []);
  const flowIdRef = useRef(0);
  const modeMotion = useRef(new Animated.Value(1)).current;
  const [mode, setMode] = useState("signup"); // signup | login
  const [step, setStep] = useState(1); // signup: 1 details, 2 location, 3 OTP; login: 1 details, 2 OTP
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [demoOtp, setDemoOtp] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  // Account-gate redirect (server refuses the OTP): 'signup' | 'login' | null.
  // Entered phone is preserved when the user accepts — the account gates at
  // request-otp return a pivot direction, never a dead end.
  const [loginPivot, setLoginPivot] = useState(null);
  const [countdown, setCountdown] = useState(0);
  const [otpExpiryMinutes, setOtpExpiryMinutes] = useState(5);
  const timerRef = useRef(null);

  // ---- Location step (signup) ----
  // locMode: 'auto' (GPS detect + confirm) | 'pincode' (pincode lookup)
  const [locMode, setLocMode] = useState("auto");
  // Confirmed location — sent to verify-otp. Server re-validates the pincode.
  const [locResult, setLocResult] = useState(null); // { pincode, state, city, district, latitude, longitude }
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState("");
  const [lookupCode, setLookupCode] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [locationWaitExpired, setLocationWaitExpired] = useState(false);
  // Manual fields
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [cityOptions, setCityOptions] = useState([]);
  const [cityLoading, setCityLoading] = useState(false);
  const [cityLoadError, setCityLoadError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(null); // 'city' | 'state' | null
  // Auto-detect request ownership: seq owns `detecting` so a superseded request
  // can never leave the spinner stuck on; point dedupes watcher ticks.
  const detectSeqRef = useRef(0);
  const activeDetectPointRef = useRef(null);
  const aliveRef = useRef(true);

  useEffect(
    () => () => {
      clearInterval(timerRef.current);
      aliveRef.current = false;
    },
    [],
  );

  useEffect(() => {
    if (mode !== "signup" || step !== 2 || locMode !== "auto" || locResult) {
      setLocationWaitExpired(false);
      return undefined;
    }
    setLocationWaitExpired(false);
    const timeout = setTimeout(() => setLocationWaitExpired(true), 15000);
    return () => clearTimeout(timeout);
  }, [locMode, locResult, mode, step]);

  useEffect(() => {
    if (
      mode === "signup" &&
      step === 2 &&
      locMode === "auto" &&
      !locResult &&
      detectedPincode &&
      !lookupCode
    ) {
      setLookupCode(String(detectedPincode));
    }
  }, [detectedPincode, locMode, locResult, lookupCode, mode, step]);

  // Auto-detect: when the location step is reached and GPS coordinates are
  // available, ask the backend to reverse-geocode them into a full location.
  // Signup NEVER completes without a resolved coordinate pair: GPS success
  // supplies it, and GPS failure routes to the pincode/manual fallback which
  // forward-geocodes the typed location before the account is created.
  //
  // The app-level watcher feeds a NEW `coordinates` object every ~5s, so this
  // effect re-runs while a request is in flight. A per-run sequence id owns
  // `detecting`: only the newest run may clear it, and same-point ticks are
  // deduped — a superseded or duplicate re-run can never leave the spinner
  // stuck on (regression: watcher tick cancelled the in-flight request and
  // its `.finally` skipped setDetecting(false), deadlocking detection).
  useEffect(() => {
    if (mode !== "signup" || step !== 2 || locMode !== "auto" || locResult) return;
    if (!coordinates) return;
    const point = { latitude: coordinates.latitude, longitude: coordinates.longitude };
    const pending = activeDetectPointRef.current;
    if (pending && pending.latitude === point.latitude && pending.longitude === point.longitude) {
      return; // already resolving this same fix — don't spam the geocoder
    }
    const seq = ++detectSeqRef.current;
    activeDetectPointRef.current = point;
    setDetecting(true);
    setDetectError("");
    api
      .reverseGeocode(point.latitude, point.longitude)
      .then(async (res) => {
        if (!aliveRef.current) return;
        if (!res) return;
        let resolved = res;
        if (res.pincode && (!res.state || !res.city)) {
          try {
            resolved = await api.lookupPincode(String(res.pincode));
          } catch {
            resolved = res;
          }
        } else if (!res.pincode && detectedPincode) {
          try {
            resolved = await api.lookupPincode(String(detectedPincode));
          } catch {
            resolved = res;
          }
        }
        if (!aliveRef.current || detectSeqRef.current !== seq) return;
        activeDetectPointRef.current = null;
        if (resolved.pincode && resolved.state && resolved.city) {
          setLocResult({
            pincode: resolved.pincode,
            state: resolved.state,
            city: resolved.city,
            district: resolved.district || resolved.city,
            latitude: res.latitude ?? point.latitude,
            longitude: res.longitude ?? point.longitude,
          });
        } else {
          setDetectError(t("auth.locationDetectFailed"));
          setLookupCode(resolved.pincode || detectedPincode || "");
        }
      })
      .catch(() => {
        if (!aliveRef.current || detectSeqRef.current !== seq) return;
        activeDetectPointRef.current = null;
        setDetectError(t("auth.locationDetectFailed"));
        if (detectedPincode) setLookupCode(detectedPincode);
      })
      .finally(() => {
        if (!aliveRef.current || detectSeqRef.current !== seq) return;
        activeDetectPointRef.current = null;
        setDetecting(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, step, locMode, locResult, coordinates]);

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
    setCityLoadError("");
    if (!state) {
      setErrors((p) => ({ ...p, city: t("auth.selectStateFirst") }));
      return;
    }
    setPickerOpen("city");
    setCityLoading(true);
    setCityOptions([]);
    try {
      setCityOptions(await getCitiesCached(state));
    } catch {
      setCityLoadError(t("auth.cityLoadFailed"));
    } finally {
      setCityLoading(false);
    }
  };

  const validateDetails = () => {
    const errs = {};
    if (mode === "signup" && !name.trim()) errs.name = t("auth.nameRequired");
    if (!isValidMobileNumber(phone)) errs.phone = t("auth.invalidPhone");
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateManualLocation = () => {
    const errs = {};
    if (!state) errs.state = t("auth.stateRequired");
    if (!city) errs.city = t("auth.cityRequired");
    if (!isValidPincode(lookupCode)) errs.lookupCode = t("auth.invalidPincode");
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const continueSignup = () => {
    if (!validateDetails()) return;
    setLocMode("auto");
    setLocResult(null);
    setDetectError("");
    setLookupError("");
    setLocationWaitExpired(false);
    setStep(2);
    onRetryLocation?.();
  };

  const handleRequestOtp = async ({ fromStep } = {}) => {
    const requestId = ++flowIdRef.current;
    setFormError("");
    if (step === 1 && !validateDetails()) return;
    if (mode === "signup" && step === 2 && !locResult?.latitude) {
      setErrors({ location: t("auth.locationRequired") });
      return;
    }
    setBusy(true);
    setLoginPivot(null);
    try {
      const res = await api.requestOtp(phone, mode);
      if (requestId !== flowIdRef.current) return;
      setDemoOtp(res?.otpDemo || "");
      if (Number(res?.expiresInMinutes) > 0)
        setOtpExpiryMinutes(Number(res.expiresInMinutes));
      const next = fromStep || (mode === "signup" ? 3 : 2);
      setStep(next);
      if (__DEV__) {
        setFormError(`Use OTP ${res?.otpDemo || DEV_OTP}`);
      }
      const retryAfter = Number(res?.retryAfter) > 0 ? Number(res.retryAfter) : 30;
      startCountdown(retryAfter);
    } catch (err) {
      if (requestId !== flowIdRef.current) return;
      if (err.code === "ACCOUNT_NOT_FOUND") {
        setLoginPivot("signup");
        setFormError(t("auth.noAccountFound"));
        setStep(1);
        setOtp("");
        setCountdown(0);
        clearInterval(timerRef.current);
        return;
      }
      if (err.code === "ACCOUNT_EXISTS") {
        setLoginPivot("login");
        setFormError(t("auth.accountExists"));
        setStep(1);
        setOtp("");
        setCountdown(0);
        clearInterval(timerRef.current);
        return;
      }
      if (__DEV__) {
        setDemoOtp(DEV_OTP);
        setStep(fromStep || (mode === "signup" ? 3 : 2));
        startCountdown(30);
        setFormError("Development mode: use OTP 123456");
        return;
      }
      const retryAfter = Number(err?.retryAfter) > 0 ? Number(err.retryAfter) : 0;
      if (!err.status) {
        setFormError(t("auth.serverUnreachable"));
      } else if (err.code === "RATE_LIMITED") {
        setFormError(
          retryAfter > 0
            ? t("auth.otpTooFast", { seconds: retryAfter })
            : t("auth.otpTooFast", { seconds: 0 }),
        );
      } else if (err.code === "TOO_MANY_REQUESTS") {
        setFormError(
          retryAfter > 0
            ? t("auth.otpTooMany", { seconds: retryAfter })
            : t("auth.otpTooMany", { seconds: 0 }),
        );
      } else {
        setFormError(err.message || t("auth.requestFailed"));
      }
      if (retryAfter > 0) startCountdown(retryAfter);
    } finally {
      if (requestId === flowIdRef.current) {
        setBusy(false);
      }
    }
  };

  const handleVerifyOtp = async () => {
    const verifyId = ++flowIdRef.current;
    setFormError("");
    if (!otp.trim()) {
      setErrors({ otp: t("auth.otpRequired") });
      return;
    }
    const enteredOtp = otp.trim();
    if (mode === "signup" && !locResult?.latitude) {
      setErrors({ location: t("auth.locationRequired") });
      return;
    }
    if (__DEV__ && enteredOtp === DEV_OTP) {
      const profile = {
        id: `dev-user-${Date.now()}`,
        name: mode === "signup" ? name.trim() : "Demo Citizen",
        contact: phone,
        pincode: mode === "signup" ? locResult?.pincode || lookupCode : "",
        city: mode === "signup" ? locResult?.city || city : "",
        state: mode === "signup" ? locResult?.state || state : "",
        district: mode === "signup" ? locResult?.district || city : "",
        points: 0,
        verifiedReports: 0,
      };
      onAuthSuccess("dev-token", profile);
      return;
    }
    setBusy(true);
    try {
      const res = await api.verifyOtp(phone, enteredOtp, {
        name: mode === "signup" ? name : undefined,
        pincode: mode === "signup" ? locResult?.pincode : undefined,
        state: mode === "signup" ? locResult?.state : undefined,
        city: mode === "signup" ? locResult?.city : undefined,
        latitude: mode === "signup" ? locResult?.latitude : undefined,
        longitude: mode === "signup" ? locResult?.longitude : undefined,
      });
      if (verifyId !== flowIdRef.current) return;
      if (res && res.token && res.user) {
        onAuthSuccess(res.token, res.user);
      }
    } catch (err) {
      if (verifyId !== flowIdRef.current) return;
      if (err.code === "INVALID_OTP" && Number(err.attemptsLeft) >= 0) {
        setFormError(t("auth.otpIncorrectAttempts", { attempts: err.attemptsLeft }));
      } else if (err.code === "OTP_EXPIRED") {
        setFormError(t("auth.otpExpired"));
      } else if (err.code === "ATTEMPTS_EXCEEDED") {
        setFormError(t("auth.otpAttemptsExceeded"));
      } else if (err.code === "OTP_USED") {
        setFormError(t("auth.otpUsed"));
      } else {
        setFormError(err.message || t("auth.verifyFailed"));
      }
      setErrors({});
    } finally {
      if (verifyId === flowIdRef.current) {
        setBusy(false);
      }
    }
  };

  // Pincode fallback: India Post lookup resolves pincode → state/city/district,
  // then the SAME forward-geocoder pins it to real coordinates (D1/D2 — a
  // typed pincode becomes the authoritative location, never a null-coords account).
  const handlePincodeLookup = async () => {
    const lookupId = ++flowIdRef.current;
    setLookupError("");
    if (!isValidPincode(lookupCode)) {
      setErrors({ lookupCode: t("auth.invalidPincode") });
      return;
    }
    setLookupBusy(true);
    try {
      const res = await api.lookupPincode(lookupCode.trim());
      if (lookupId !== flowIdRef.current) return;
      let coords;
      try {
        coords = await resolveTypedLocation(lookupCode.trim());
      } catch {
        if (lookupId !== flowIdRef.current) return;
        setLookupError(t("auth.coordinateResolveFailed"));
        return;
      }
      if (lookupId !== flowIdRef.current) return;
      setLocResult({
        pincode: res.pincode,
        state: res.state,
        city: res.city,
        district: res.district,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      setErrors((p) => ({ ...p, lookupCode: undefined }));
    } catch (err) {
      if (lookupId !== flowIdRef.current) return;
      setLookupError(
        err?.code === "PINCODE_NOT_FOUND"
          ? t("auth.pincodeNotFound")
          : t("auth.pincodeLookupFailed"),
      );
    } finally {
      if (lookupId === flowIdRef.current) {
        setLookupBusy(false);
      }
    }
  };

  const confirmManualLocation = async () => {
    if (!validateManualLocation()) return;
    setLookupBusy(true);
    try {
      const coords = await resolveTypedLocation(lookupCode.trim());
      setLocResult({
        pincode: lookupCode.trim(),
        state,
        city,
        district: city,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
    } catch {
      setLookupError(t("auth.coordinateResolveFailed"));
    } finally {
      setLookupBusy(false);
    }
  };

  const switchMode = (next) => {
    if (next === mode) return;
    flowIdRef.current += 1;
    modeMotion.setValue(0);
    setMode(next);
    setStep(1);
    setName("");
    setPhone("");
    setErrors({});
    setFormError("");
    setBusy(false);
    setOtp("");
    setDemoOtp("");
    setLocResult(null);
    setLocMode("auto");
    setLookupCode("");
    setLookupError("");
    setDetecting(false);
    setDetectError("");
    setLookupBusy(false);
    setState("");
    setCity("");
    setCityOptions([]);
    setCityLoadError("");
    setPickerOpen(null);
    setCountdown(0);
    setOtpExpiryMinutes(5);
    setLoginPivot(null);
    clearInterval(timerRef.current);
    Animated.timing(modeMotion, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  // Account-gate pivot: switch login⇄signup WITHOUT wiping the entered phone.
  // Used when the server refuses an OTP with ACCOUNT_NOT_FOUND / ACCOUNT_EXISTS
  // ("No account for this number — sign up instead" / "Account exists — login
  // instead"). Same reset as switchMode minus name/phone so the user lands on
  // step 1 with their number still in the field.
  const switchModePreservingPhone = (next) => {
    if (next === mode) return;
    flowIdRef.current += 1;
    modeMotion.setValue(0);
    setMode(next);
    setStep(1);
    setErrors({});
    setFormError("");
    setBusy(false);
    setOtp("");
    setDemoOtp("");
    setLocResult(null);
    setLocMode("auto");
    setLookupCode("");
    setLookupError("");
    setDetecting(false);
    setDetectError("");
    setLookupBusy(false);
    setState("");
    setCity("");
    setCityOptions([]);
    setCityLoadError("");
    setPickerOpen(null);
    setCountdown(0);
    setOtpExpiryMinutes(5);
    setLoginPivot(null);
    clearInterval(timerRef.current);
    Animated.timing(modeMotion, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const goBackToLocation = () => {
    setStep(2);
    setOtp("");
    setFormError("");
  };

  // Signup: step 3 → location, step 2 → details. Login: step 2 → details.
  // Back navigation always preserves everything already entered — only the
  // current step's transient state is cleared.
  const handleStepBack = () => {
    if (mode === "signup" && step === 3) {
      goBackToLocation();
      return;
    }
    setStep(Math.max(1, step - 1));
    setOtp("");
    setFormError("");
  };

  // Auto mode: forget the detected result so the detect effect re-runs.
  const redetect = () => {
    setLocResult(null);
    setDetectError("");
    setLookupError("");
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Indian Tricolor Bar */}
      <View style={styles.tricolor}>
        <View style={[styles.triStripe, { backgroundColor: FLAG_SAFFRON }]} />
        <View style={[styles.triStripe, { backgroundColor: FLAG_WHITE }]} />
        <View style={[styles.triStripe, { backgroundColor: FLAG_GREEN }]} />
      </View>

      {sessionExpired && (
        <View style={styles.sessionExpiredBanner}>
          <Text style={styles.sessionExpiredText}>{t("auth.sessionExpired")}</Text>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandSection}>
          <View style={styles.logoCircle}>
            <Icon name="account_balance" size={36} color={colors.primary} />
          </View>
          <Text style={styles.appName}>ForLok</Text>
          <Text style={styles.tagline}>{t("app.tagline")}</Text>
        </View>

        <View
          style={[styles.loginCard, step === 1 && styles.authCardFixed]}
        >
          {/* Mode switcher */}
          <View style={styles.modeRow}>
            {["signup", "login"].map((m) => (
              <TouchableOpacity
                key={m}
                style={[styles.modeTab, mode === m && styles.modeTabActive]}
                onPress={() => switchMode(m)}
              >
                <Text
                  style={[styles.modeTabText, mode === m && styles.modeTabTextActive]}
                >
                  {m === "signup" ? t("auth.createAccount") : t("auth.login")}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Animated.View
            style={[
              styles.authTransition,
              {
                opacity: modeMotion,
                transform: [
                  {
                    translateX: modeMotion.interpolate({
                      inputRange: [0, 1],
                      outputRange: [12, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            {step === 1 && (
              <View style={styles.cardHeading}>
                <Text style={styles.cardHeadingTitle}>
                  {mode === "login" ? t("auth.welcomeBack") : t("auth.newAccount")}
                </Text>
                <Text style={styles.cardHeadingSub}>
                  {mode === "login" ? t("auth.welcomeBackSub") : t("auth.newAccountSub")}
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
                  <Icon name="arrow_back" size={18} color={colors.primary} />
                  <Text style={styles.backLabel}>{t("common.back")}</Text>
                </TouchableOpacity>
                <Text style={styles.stepCounter}>
                  {t("auth.stepOf", { step, total: mode === "signup" ? 3 : 2 })}
                </Text>
              </View>
            )}

            {step === 1 && (
              <>
                {mode === "signup" && (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>{t("auth.fullName")}</Text>
                    <TextInput
                      style={[styles.input, errors.name && styles.inputError]}
                      placeholder={t("auth.enterNameHint")}
                      placeholderTextColor={colors.muted}
                      value={name}
                      onChangeText={(v) => {
                        setName(v);
                        if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                      }}
                      maxLength={80}
                    />
                    {errors.name ? (
                      <Text style={styles.errorText}>{errors.name}</Text>
                    ) : null}
                  </View>
                )}

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{t("auth.mobileNumber")}</Text>
                  <View style={[styles.phoneRow, errors.phone && styles.inputError]}>
                    <Text style={styles.countryCode}>+91</Text>
                    <TextInput
                      style={styles.phoneInput}
                      placeholder={t("auth.enterMobileHint")}
                      placeholderTextColor={colors.muted}
                      value={phone}
                      onChangeText={(v) => {
                        setPhone(v.replace(/\D/g, "").slice(0, 10));
                        if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
                      }}
                      keyboardType="phone-pad"
                      maxLength={10}
                      editable={!busy}
                    />
                  </View>
                  {errors.phone ? (
                    <Text style={styles.errorText}>{errors.phone}</Text>
                  ) : null}
                </View>

                {formError ? <Text style={styles.formError}>{formError}</Text> : null}

                {step === 1 && loginPivot && (
                  <TouchableOpacity
                    style={styles.pivotBtn}
                    onPress={() => switchModePreservingPhone(loginPivot)}
                    activeOpacity={0.85}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  >
                    <Text style={styles.pivotBtnText}>
                      {loginPivot === "signup"
                        ? t("auth.createAccountInstead")
                        : t("auth.loginInstead")}
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    (busy || countdown > 0) && styles.btnDisabled,
                  ]}
                  onPress={() => {
                    if (mode === "signup") {
                      continueSignup();
                    } else {
                      handleRequestOtp({ fromStep: 2 });
                    }
                  }}
                  disabled={busy || countdown > 0}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryBtnText}>
                    {mode === "signup"
                      ? t("common.next")
                      : countdown > 0
                        ? t("auth.resendIn", { seconds: countdown })
                        : busy
                          ? t("auth.sending")
                          : t("auth.requestOtp")}
                  </Text>
                  {!busy && countdown === 0 && (
                    <Icon name="arrow_forward" size={18} color={colors['primary-content']} />
                  )}
                </TouchableOpacity>

                {mode === "signup" ? (
                  <Text style={styles.otpInfo}>{t("auth.locationStepHint")}</Text>
                ) : (
                  <Text style={styles.otpInfo}>{t("auth.otpInfo")}</Text>
                )}
              </>
            )}

            {step === 2 && mode === "signup" && (
              <>
                <Text style={styles.otpTitle}>{t("auth.locationStepTitle")}</Text>

                {errors.location ? (
                  <Text style={styles.errorText}>{errors.location}</Text>
                ) : null}

                {locMode === "auto" ? (
                  <>
                    <View style={styles.locationChoiceRow}>
                      <TouchableOpacity
                        style={[styles.locationChoice, styles.locationChoiceActive]}
                        onPress={() => {
                          setLocMode("auto");
                          setLocResult(null);
                          setDetectError("");
                          onRetryLocation?.();
                        }}
                        activeOpacity={0.85}
                      >
                        <Icon name="my_location" size={18} color={colors.primary} />
                        <Text style={styles.locationChoiceActiveText}>
                          Current location
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.locationChoice}
                        onPress={() => {
                          setLocMode("pincode");
                          setLocResult(null);
                          setLookupError("");
                        }}
                        activeOpacity={0.85}
                      >
                        <Icon name="pin_drop" size={18} color={colors.muted} />
                        <Text style={styles.locationChoiceText}>Use pincode</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Auto-detect result / progress / failure */}
                    {detecting && (
                      <View style={styles.locationBox}>
                        <Icon name="gps_fixed" size={16} color={colors.secondary} />
                        <View style={styles.locationBoxBody}>
                          <Text style={styles.locationBoxText}>
                            {t("auth.detectingLocation")}
                          </Text>
                        </View>
                      </View>
                    )}

                    {!detecting && locResult && (
                      <View style={[styles.locationBox, styles.locationBoxConfirmed]}>
                        <Icon name="check_circle" size={18} color={colors.success} />
                        <View style={styles.locationBoxBody}>
                          <Text style={styles.locationConfirmedTitle}>
                            {t("auth.locationDetected")}
                          </Text>
                          <Text style={styles.locationConfirmedText}>
                            {[locResult.city, locResult.state].filter(Boolean).join(", ")}
                            {locResult.pincode ? ` · ${locResult.pincode}` : ""}
                          </Text>
                          <TouchableOpacity
                            onPress={redetect}
                            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                          >
                            <Text style={styles.locationAction}>
                              {t("auth.detectAgain")}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}

                    {!detecting && !locResult && detectError && (
                      <View style={styles.locationBox}>
                        <Icon name="gps_off" size={16} color={colors.error} />
                        <View style={styles.locationBoxBody}>
                          <Text style={styles.locationBoxText}>{detectError}</Text>
                        </View>
                      </View>
                    )}

                    {!detecting && coordinates && !locResult && (
                      <View style={styles.locationBox}>
                        <Icon name="my_location" size={16} color={colors.success} />
                        <View style={styles.locationBoxBody}>
                          <Text style={styles.locationConfirmedTitle}>
                            GPS location detected
                          </Text>
                          <Text style={styles.locationBoxText}>
                            {coordinates.latitude.toFixed(5)},{" "}
                            {coordinates.longitude.toFixed(5)}
                          </Text>
                        </View>
                      </View>
                    )}

                    {!detecting &&
                      !locResult &&
                      !detectError &&
                      !locationError &&
                      !locationWaitExpired && (
                        <View style={styles.locationBox}>
                          <Icon name="gps_fixed" size={16} color={colors.secondary} />
                          <View style={styles.locationBoxBody}>
                            <Text style={styles.locationBoxText}>
                              {t("auth.detectingLocation")}
                            </Text>
                            <Text style={styles.locationBoxText}>
                              {t("auth.locationFallbackHint")}
                            </Text>
                          </View>
                        </View>
                      )}

                    {!detecting && !locResult && !detectError && locationWaitExpired && (
                      <View style={styles.locationBox}>
                        <Icon name="gps_off" size={16} color={colors.error} />
                        <View style={styles.locationBoxBody}>
                          <Text style={styles.locationBoxText}>
                            We could not get a GPS fix. Check Location Services and try
                            again, or use your pincode.
                          </Text>
                          <View style={styles.locationBoxActions}>
                            {onRetryLocation && (
                              <TouchableOpacity onPress={onRetryLocation}>
                                <Text style={styles.locationAction}>Try again</Text>
                              </TouchableOpacity>
                            )}
                            <TouchableOpacity onPress={() => setLocMode("pincode")}>
                              <Text style={styles.locationAction}>Use pincode</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    )}

                    {!detecting && !locResult && locationError && (
                      <View style={styles.locationBox}>
                        <Icon name="gps_off" size={16} color={colors.error} />
                        <View style={styles.locationBoxBody}>
                          <Text style={styles.locationBoxText}>
                            {locationError.message || t("auth.locationDeniedHint")}
                          </Text>
                          <Text style={styles.locationBoxText}>
                            {t("auth.locationDeniedHint")}
                          </Text>
                          <View style={styles.locationBoxActions}>
                            {onRetryLocation && (
                              <TouchableOpacity
                                onPress={onRetryLocation}
                                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                              >
                                <Text style={styles.locationAction}>
                                  {t("common.retry")}
                                </Text>
                              </TouchableOpacity>
                            )}
                            {locationStatus === "permanently_denied" &&
                              onOpenSettings && (
                                <TouchableOpacity
                                  onPress={onOpenSettings}
                                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                                >
                                  <Text style={styles.locationAction}>
                                    {t("auth.openSettings")}
                                  </Text>
                                </TouchableOpacity>
                              )}
                          </View>
                          {!detecting && (
                            <View style={styles.locationBoxActions}>
                              <TouchableOpacity onPress={() => setLocMode("pincode")}>
                                <Text style={styles.locationAction}>Use pincode</Text>
                              </TouchableOpacity>
                            </View>
                          )}
                        </View>
                      </View>
                    )}

                    <View style={styles.locationBoxActions}>
                      <TouchableOpacity
                        style={[
                          styles.primaryBtn,
                          styles.btnFlex,
                          busy && styles.btnDisabled,
                        ]}
                        onPress={() => handleRequestOtp({ fromStep: 3 })}
                        disabled={busy || !locResult?.latitude}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.primaryBtnText}>
                          {busy ? t("auth.sending") : t("auth.confirmLocation")}
                        </Text>
                        {!busy && (
                          <Icon name="check" size={18} color={colors['primary-content']} />
                        )}
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.locationHintText}>
                      Confirm the detected area before continuing.
                    </Text>
                  </>
                ) : (
                  <>
                    <View style={styles.locationChoiceRow}>
                      <TouchableOpacity
                        style={styles.locationChoice}
                        onPress={() => {
                          setLocMode("auto");
                          setLocResult(null);
                          setDetectError("");
                          onRetryLocation?.();
                        }}
                        activeOpacity={0.85}
                      >
                        <Icon
                          name="my_location"
                          size={18}
                          color={colors.muted}
                        />
                        <Text style={styles.locationChoiceText}>Current location</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.locationChoice, styles.locationChoiceActive]}
                        onPress={() => setLocMode("pincode")}
                        activeOpacity={0.85}
                      >
                        <Icon name="pin_drop" size={18} color={colors.primary} />
                        <Text style={styles.locationChoiceActiveText}>Use pincode</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Enter pincode</Text>
                      <View
                        style={[styles.phoneRow, errors.lookupCode && styles.inputError]}
                      >
                        <TextInput
                          style={styles.phoneInput}
                          placeholder={t("auth.enterPincodeHint")}
                          placeholderTextColor={colors.muted}
                          value={lookupCode}
                          onChangeText={(v) => {
                            setLookupCode(v.replace(/\D/g, "").slice(0, 6));
                            setLocResult(null);
                            if (errors.lookupCode)
                              setErrors((p) => ({ ...p, lookupCode: undefined }));
                            if (lookupError) setLookupError("");
                          }}
                          keyboardType="number-pad"
                          maxLength={6}
                        />
                        <TouchableOpacity
                          style={[styles.inlineBtn, lookupBusy && styles.btnDisabled]}
                          onPress={handlePincodeLookup}
                          disabled={lookupBusy}
                        >
                          <Text style={styles.inlineBtnText}>
                            {lookupBusy ? t("common.loading") : "Find area"}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      {lookupError ? (
                        <Text style={styles.errorText}>{lookupError}</Text>
                      ) : null}
                      {errors.lookupCode ? (
                        <Text style={styles.errorText}>{errors.lookupCode}</Text>
                      ) : null}
                    </View>

                    {locResult && (
                      <View style={[styles.locationBox, styles.locationBoxConfirmed]}>
                        <Icon name="check_circle" size={18} color={colors.success} />
                        <View style={styles.locationBoxBody}>
                          <Text style={styles.locationConfirmedTitle}>Area found</Text>
                          <Text style={styles.locationConfirmedText}>
                            {[locResult.city, locResult.state].filter(Boolean).join(", ")}{" "}
                            · {locResult.pincode}
                          </Text>
                        </View>
                      </View>
                    )}

                    <View style={styles.locationBoxActions}>
                      <TouchableOpacity
                        style={[
                          styles.primaryBtn,
                          styles.btnFlex,
                          busy && styles.btnDisabled,
                        ]}
                        onPress={() => handleRequestOtp({ fromStep: 3 })}
                        disabled={busy || !locResult?.latitude}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.primaryBtnText}>
                          {t("auth.confirmLocation")}
                        </Text>
                        <Icon name="check" size={18} color={colors['primary-content']} />
                      </TouchableOpacity>
                    </View>
                  </>
                )}

                {formError ? <Text style={styles.formError}>{formError}</Text> : null}
              </>
            )}

            {(step === 3 || (step === 2 && mode === "login")) && (
              <>
                <Text style={styles.otpTitle}>
                  {t("auth.otpSentTo")} +91 {phone}
                </Text>

                <Text style={styles.otpInfo}>
                  {t("auth.otpExpiresIn", { minutes: otpExpiryMinutes })}
                </Text>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>OTP</Text>
                  <TextInput
                    style={[
                      styles.input,
                      errors.otp && styles.inputError,
                      styles.otpInput,
                    ]}
                    placeholder={t("auth.otpPlaceholder")}
                    placeholderTextColor={colors.muted}
                    value={otp}
                    onChangeText={(v) => {
                      setOtp(v.replace(/\D/g, "").slice(0, 6));
                      if (errors.otp) setErrors((p) => ({ ...p, otp: undefined }));
                    }}
                    keyboardType="number-pad"
                    maxLength={6}
                    autoFocus
                    editable={!busy}
                  />
                  {errors.otp ? <Text style={styles.errorText}>{errors.otp}</Text> : null}
                </View>

                {formError ? <Text style={styles.formError}>{formError}</Text> : null}

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    (busy || otp.trim().length !== 6) && styles.btnDisabled,
                  ]}
                  onPress={handleVerifyOtp}
                  disabled={busy || otp.trim().length !== 6}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryBtnText}>
                    {busy ? t("auth.verifying") : t("auth.verifyOtp")}
                  </Text>
                  {!busy && <Icon name="check" size={18} color={colors['primary-content']} />}
                </TouchableOpacity>

                <View style={styles.resendRow}>
                  {countdown > 0 ? (
                    <Text style={styles.resendHint}>
                      {t("auth.resendIn", { seconds: countdown })}
                    </Text>
                  ) : (
                    <TouchableOpacity
                      onPress={() => handleRequestOtp({ fromStep: step })}
                      disabled={busy}
                    >
                      <Text style={styles.resendBtn}>{t("auth.resendOtp")}</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => (mode === "signup" ? goBackToLocation() : setStep(1))}
                    disabled={busy}
                  >
                    <Text style={styles.resendBtn}>
                      {mode === "signup" ? t("auth.backToLocation") : t("common.back")}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* Trust Indicator */}
            <View style={styles.trustSection}>
              <View style={styles.trustIcon}>
                <Icon name="verified_user" size={18} color={colors.secondary} />
              </View>
              <View style={styles.trustContent}>
                <Text style={styles.trustTitle}>{t("auth.governmentIdentity")}</Text>
                <Text style={styles.trustDesc}>{t("auth.govDesc")}</Text>
              </View>
            </View>
          </Animated.View>
        </View>

        <View style={styles.footer}>
          <View style={styles.footerLinks}>
            <Text style={styles.footerLink}>{t("auth.terms")}</Text>
            <View style={styles.footerDot} />
            <Text style={styles.footerLink}>{t("auth.privacy")}</Text>
          </View>
          <View style={styles.footerSecure}>
            <Icon name="lock" size={14} color={colors.muted} />
            <Text style={styles.footerSecureText}>{t("app.secureGateway")}</Text>
          </View>
        </View>
      </ScrollView>

      <OptionPicker
        visible={pickerOpen === "state"}
        title={t("auth.selectState")}
        options={INDIAN_STATES}
        selected={state}
        onSelect={(v) => {
          setState(v);
          setCity(""); // a city from another state must never remain selected
          setCityOptions([]);
          if (errors.state) setErrors((p) => ({ ...p, state: undefined }));
          if (errors.city) setErrors((p) => ({ ...p, city: undefined }));
        }}
        onClose={() => setPickerOpen(null)}
      />
      <OptionPicker
        visible={pickerOpen === "city"}
        title={t("auth.selectCity")}
        options={cityOptions}
        selected={city}
        loading={cityLoading}
        loadingText={t("common.loading")}
        emptyText={cityLoadError || t("auth.cityLoadFailed")}
        onSelect={(v) => {
          setCity(v);
          if (errors.city) setErrors((p) => ({ ...p, city: undefined }));
        }}
        onClose={() => setPickerOpen(null)}
      />
    </KeyboardAvoidingView>
  );
}

const FLAG_SAFFRON = "#FF9933";
const FLAG_WHITE = "#FFFFFF";
const FLAG_GREEN = "#138808";

function createStyles(colors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors["base-100"] },
    tricolor: { flexDirection: "row", height: 4 },
    triStripe: { flex: 1 },
    sessionExpiredBanner: {
      backgroundColor: colors["error-container"],
      paddingVertical: 8,
      paddingHorizontal: 16,
    },
    sessionExpiredText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: "500",
      color: colors["error-container-content"],
      textAlign: "center",
    },
    scrollContent: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
      paddingTop: 24,
      paddingBottom: 24,
    },
    brandSection: { alignItems: "center", marginBottom: 18 },
    logoCircle: {
      width: 78,
      height: 78,
      borderRadius: 39,
      backgroundColor: colors["primary-container"],
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 8,
    },
    appName: { fontSize: 24, lineHeight: 32, fontWeight: "700", color: colors.primary },
    tagline: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: "400",
      color: colors.muted,
      textAlign: "center",
      maxWidth: 280,
      marginTop: 4,
    },
    loginCard: {
      width: "100%",
      maxWidth: 440,
      minHeight: 620,
      backgroundColor: colors["base-100"],
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors["base-300"],
      padding: 20,
      gap: 16,
    },
    authCardFixed: {
      height: 620,
    },
    authTransition: {
      minHeight: 390,
      paddingTop: 8,
      gap: 18,
    },
    modeRow: {
      flexDirection: "row",
      backgroundColor: colors["base-200"],
      borderRadius: 16,
      padding: 4,
      gap: 4,
      marginBottom: 4,
    },
    stepHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    backBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: 4,
      paddingRight: 8,
    },
    backLabel: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: colors.primary },
    stepCounter: { fontSize: 11, lineHeight: 14, fontWeight: "500", color: colors.muted },
    modeTab: {
      flex: 1,
      minHeight: 44,
      paddingVertical: 11,
      borderRadius: 12,
      alignItems: "center",
    },
    modeTabActive: { backgroundColor: colors.primary },
    modeTabText: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: colors.muted },
    modeTabTextActive: { color: colors["primary-content"] },
    cardHeading: { alignItems: "center", gap: 6, paddingTop: 2, marginBottom: 4 },
    cardHeadingTitle: { fontSize: 22, lineHeight: 28, fontWeight: "600", color: colors.baseContent, textAlign: "center" },
    cardHeadingSub: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: "400",
      color: colors.muted,
      textAlign: "center",
      maxWidth: 300,
    },
    fieldGroup: { gap: 8, marginBottom: 4 },
    fieldLabel: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: colors.baseContent, paddingLeft: 4 },
    phoneRow: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colors["base-300"],
      borderRadius: 12,
      overflow: "hidden",
      minHeight: 50,
      backgroundColor: colors["base-100"],
    },
    countryCode: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: "400",
      color: colors.muted,
      paddingLeft: 12,
      paddingRight: 4,
    },
    phoneInput: {
      flex: 1,
      fontSize: 16,
      lineHeight: 24,
      fontWeight: "400",
      color: colors.baseContent,
      paddingVertical: 12,
      paddingHorizontal: 8,
    },
    input: {
      fontSize: 16,
      lineHeight: 24,
      fontWeight: "400",
      color: colors.baseContent,
      borderWidth: 1,
      borderColor: colors["base-300"],
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 14,
      minHeight: 50,
      backgroundColor: colors["base-100"],
    },
    otpInput: { textAlign: "center", fontSize: 24, letterSpacing: 12, fontWeight: "700", color: colors.baseContent },
    selectField: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderWidth: 1,
      borderColor: colors["base-300"],
      borderRadius: 12,
      minHeight: 50,
      paddingVertical: 12,
      paddingHorizontal: 14,
      backgroundColor: colors["base-100"],
    },
    selectText: { fontSize: 16, lineHeight: 24, fontWeight: "400", color: colors.baseContent },
    selectPlaceholder: { fontSize: 16, lineHeight: 24, fontWeight: "400", color: colors.muted },
    inputError: { borderColor: colors.error },
    errorText: { fontSize: 11, lineHeight: 14, fontWeight: "500", color: colors.error, paddingLeft: 4 },
    formError: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: colors.error, textAlign: "center" },
    pivotBtn: {
      marginTop: 8,
      alignSelf: "center",
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: colors["primary-container"],
    },
    pivotBtnText: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: colors["primary-container-content"], textAlign: "center" },
    otpTitle: { fontSize: 16, lineHeight: 24, fontWeight: "400", color: colors.baseContent, textAlign: "center" },
    resendRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    resendHint: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: colors.muted },
    resendBtn: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: colors.primary },
    locationBox: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 8,
      backgroundColor: colors["base-200"],
      borderWidth: 1,
      borderColor: colors["base-300"],
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 4,
    },
    locationBoxConfirmed: {
      backgroundColor: colors["success-container"],
      borderColor: colors.success,
    },
    locationChoiceRow: {
      flexDirection: "row",
      gap: 8,
      marginBottom: 2,
      marginTop: 2,
    },
    locationChoice: {
      flex: 1,
      minHeight: 54,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingHorizontal: 8,
      borderWidth: 1,
      borderColor: colors["base-300"],
      borderRadius: 12,
      backgroundColor: colors["base-100"],
    },
    locationChoiceActive: {
      borderColor: colors.primary,
      backgroundColor: colors["primary-container"],
    },
    locationChoiceText: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: colors.muted },
    locationChoiceActiveText: {
      fontSize: 12,
      lineHeight: 16,
      color: colors["primary-container-content"],
      fontWeight: "700",
    },
    locationHintText: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: "500",
      color: colors.muted,
      textAlign: "center",
    },
    locationBoxBody: { flex: 1, gap: 4 },
    locationBoxText: { fontSize: 11, lineHeight: 16, fontWeight: "500", color: colors.muted },
    locationConfirmedTitle: { fontSize: 12, lineHeight: 16, color: colors.success, fontWeight: "700" },
    locationConfirmedText: { fontSize: 14, lineHeight: 20, color: colors.baseContent, fontWeight: "600" },
    locationBoxActions: { flexDirection: "row", gap: 16 },
    locationAction: { fontSize: 12, lineHeight: 16, color: colors.primary, fontWeight: "600" },
    inlineBtn: {
      paddingHorizontal: 12,
      paddingVertical: 12,
      backgroundColor: colors.primary,
      justifyContent: "center",
    },
    inlineBtnText: { fontSize: 12, lineHeight: 16, color: colors["primary-content"], fontWeight: "600" },
    btnFlex: { flex: 1 },
    linkRow: { alignItems: "center", paddingVertical: 2 },
    linkText: { fontSize: 12, lineHeight: 16, color: colors.primary, fontWeight: "600" },
    primaryBtn: {
      height: 48,
      backgroundColor: colors.primary,
      borderRadius: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      marginTop: 4,
    },
    btnDisabled: { opacity: 0.6 },
    primaryBtnText: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: colors["primary-content"] },
    otpInfo: { fontSize: 11, lineHeight: 14, fontWeight: "500", color: colors.muted, textAlign: "center" },
    trustSection: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
      marginTop: 8,
      paddingTop: 16,
      borderTopWidth: 1,
      borderTopColor: colors["base-300"],
    },
    trustIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors["secondary-container"],
      alignItems: "center",
      justifyContent: "center",
    },
    trustContent: { flex: 1, gap: 2 },
    trustTitle: {
      fontSize: 12,
      lineHeight: 16,
      color: colors.baseContent,
      fontWeight: "600",
      textTransform: "uppercase",
    },
    trustDesc: { fontSize: 11, lineHeight: 16, fontWeight: "500", color: colors.muted },
    footer: { alignItems: "center", marginTop: 20, gap: 8 },
    footerLinks: { flexDirection: "row", alignItems: "center", gap: 16 },
    footerLink: { fontSize: 12, lineHeight: 16, color: colors.primary },
    footerDot: {
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors["base-300"],
    },
    footerSecure: { flexDirection: "row", alignItems: "center", gap: 4, opacity: 0.6 },
    footerSecureText: { fontSize: 11, lineHeight: 14, fontWeight: "500", color: colors.muted },
  });
}
