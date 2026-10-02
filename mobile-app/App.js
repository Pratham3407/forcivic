import "./global.css";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  ActivityIndicator,
  StatusBar,
  BackHandler,
  Animated,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import Header from "./src/components/Header";
import BottomNav from "./src/components/BottomNav";
import OnboardingScreen from "./src/screens/OnboardingScreen";
import HomeScreen from "./src/screens/HomeScreen";
import MapScreen from "./src/screens/MapScreen";
import ReportIssueScreen from "./src/screens/ReportIssueScreen";
import IssueDetailScreen from "./src/screens/IssueDetailScreen";
import ProfileScreen from "./src/screens/ProfileScreen";
import LanguageSelectionScreen from "./src/screens/LanguageSelectionScreen";
import NotificationsScreen from "./src/screens/NotificationsScreen";
import IssueNotFoundScreen from "./src/screens/IssueNotFoundScreen";
import { COLORS, FONTS } from "./src/theme/colors";
import { useAppFonts } from "./src/theme/fonts";
import { ThemeProvider, useThemeController } from "./src/theme/ThemeProvider";
import {
  api,
  setAuthToken,
  setOnUnauthorized,
  subscribeNetworkStatus,
  clearApiCache,
} from "./src/services/api";
import {
  connectSocket,
  disconnectSocket,
  subscribeSocket,
} from "./src/services/socket";
import * as authStorage from "./src/utils/authStorage";
import { useUserLocation } from "./src/hooks/useUserLocation";
import {
  filterIssues,
  getIssueId,
  DEFAULT_ISSUE_FILTERS,
} from "./src/utils/issueFilters";
import { orderFeedIssues } from "./src/utils/feedUtils";
import { LanguageProvider, useI18n } from "./src/i18n/LanguageContext";
import { DEFAULT_LANGUAGE } from "./src/i18n";

export default function App() {
  const [language, setLanguage] = useState(DEFAULT_LANGUAGE);
  const fontsReady = useAppFonts();
  const theme = useThemeController();

  const changeLanguage = useCallback(async (lang) => {
    setLanguage(lang);
    try {
      await authStorage.saveLanguage(lang);
    } catch {}
  }, []);

  // Hold the first paint until the typeface and the persisted appearance
  // preference are both known, otherwise a dark-mode user gets a light flash.
  if (!fontsReady || !theme.ready) {
    return <BrandSplash />;
  }

  return (
    <ThemeProvider value={theme}>
      <SafeAreaProvider>
        <LanguageProvider language={language} onChangeLanguage={changeLanguage}>
          <AppShell onSetLanguage={setLanguage} />
        </LanguageProvider>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

// Pre-hydration splash. Pure className styling on the semantic tokens so it
// already follows the active colour scheme.
function BrandSplash() {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-primary">
      <StatusBar barStyle="light-content" />
      <Text className="text-display text-primary-content">ForLok</Text>
    </View>
  );
}

// Boot states: 'booting' (restoring session) → 'language' (first run, pick a
// language) → 'auth' (login/OTP) → 'app' (main tabs). Identity ALWAYS comes
// from the server (JWT) — never constructed or hardcoded on the device.
// Full-screen overlay (issue detail / notifications) that fades in on mount so
// opening a popped page never hard-pops. Native-driver — free animation.
function Overlay({ children }) {
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [fade]);
  return (
    <Animated.View style={[styles.detailOverlay, { opacity: fade }]}>
      {children}
    </Animated.View>
  );
}

function AppShell() {
  const location = useUserLocation();
  const { t, setLanguage } = useI18n();
  const [phase, setPhase] = useState("booting");
  const [user, setUser] = useState(null);
  const [pincode, setPincode] = useState("");
  const [activeTab, setActiveTab] = useState("feed");
  const [issues, setIssues] = useState([]);
  const [selectedIssue, setSelectedIssue] = useState(null);
  // When a popped issue detail is opened from the Map tab, remember it so the
  // map can re-open the bottom sheet when the user comes back (continuity).
  const [mapResumeIssue, setMapResumeIssue] = useState(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [issueFilters, setIssueFilters] = useState(DEFAULT_ISSUE_FILTERS);
  const [feedStatus, setFeedStatus] = useState("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [issueNotFound, setIssueNotFound] = useState(null);

  // Session identity — the real user id from verify-otp. Every upvote/comment/
  // flag/report is attributed to this server-side.
  const userId = user?.id || null;

  const matchesIssueId = (issue, id) =>
    Boolean(
      issue && id && (issue._id === id || issue.id === id || issue.ticketId === id),
    );

  // --- Boot: restore language + token, validate the session, pick a phase ---
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let savedLanguage = null;
      try {
        savedLanguage = await authStorage.loadLanguage();
      } catch {}
      if (cancelled) return;
      if (savedLanguage) setLanguage(savedLanguage);

      const token = await authStorage.loadToken();
      if (token) {
        setAuthToken(token);
        try {
          const profile = await api.getProfile();
          if (cancelled) return;
          setUser(profile);
          setPincode(profile.pincode || "");
          setPhase("app");
          return;
        } catch (err) {
          setAuthToken(null);
          await authStorage.clearToken();
        }
      }
      if (!cancelled) setPhase(savedLanguage ? "auth" : "language");
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // One 401 hook for the whole session: expired/revoked token → clean reset.
  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthToken(null);
      setSessionExpired(true);
      clearApiCache().catch(() => {});
      setUser(null);
      setSelectedIssue(null);
      setNotificationsOpen(false);
      setIssues([]);
      setActiveTab("feed");
      setIssueFilters(DEFAULT_ISSUE_FILTERS);
      setFeedStatus("loading");
      setPincode("");
      setPhase("auth");
      authStorage.clearToken().catch(() => {});
      authStorage.clearProfile().catch(() => {});
    });
  }, []);

  useEffect(() => subscribeNetworkStatus(setOffline), []);

  // Full state reset used by BOTH logout and the 401 hook — the app must never
  // render another user's data or stay on a protected screen after a session
  // ends. Phase switches FIRST so navigation can never be blocked by storage.
  const resetSession = useCallback(async () => {
    setAuthToken(null);
    setUser(null);
    setPincode("");
    setIssues([]);
    setSelectedIssue(null);
    setNotificationsOpen(false);
    setActiveTab("feed");
    setIssueFilters(DEFAULT_ISSUE_FILTERS);
    setFeedStatus("loading");
    setSessionExpired(false);
    setPhase("auth");
    clearApiCache().catch(() => {});
    await Promise.all([
      authStorage.clearToken().catch(() => {}),
      authStorage.clearProfile().catch(() => {}),
    ]);
  }, []);

  const handleAuthSuccess = useCallback(async (token, profile) => {
    setAuthToken(token);
    setUser(profile);
    setPincode(profile.pincode || "");
    setIssues([]);
    setFeedStatus("loading");
    setActiveTab("feed");
    setSelectedIssue(null);
    setNotificationsOpen(false);
    setSessionExpired(false);
    setPhase("app");
    clearApiCache().catch(() => {});
    await Promise.all([
      authStorage.saveToken(token).catch(() => {}),
      authStorage.saveProfile(profile).catch(() => {}),
    ]);
  }, []);

  const handleLogout = useCallback(() => {
    resetSession();
  }, [resetSession]);

  const refreshProfile = useCallback(async () => {
    try {
      const profile = await api.getProfile();
      if (profile && profile.id) {
        setUser(profile);
        if (profile.pincode) setPincode(profile.pincode);
        await authStorage.saveProfile(profile).catch(() => {});
      }
    } catch {}
  }, []);

  const handleUpdateProfile = useCallback(async (patch) => {
    const updated = await api.updateProfile(patch);
    if (updated) {
      setUser(updated);
      if (updated.pincode) setPincode(updated.pincode);
      await authStorage.saveProfile(updated).catch(() => {});
    }
    return updated;
  }, []);

  // Location is the source of truth for the pincode (only when the user hasn't
  // set one explicitly via profile/report).
  useEffect(() => {
    if (location.pincode && location.pincode !== pincode && user && !user.pincode) {
      setPincode(location.pincode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pincode, user]);

  // Single source of truth for filtering: ONE filtered dataset drives BOTH the
  // feed list and the map markers.
  const filteredIssues = useMemo(
    () => filterIssues(issues, issueFilters),
    [issues, issueFilters],
  );

  const orderedFeedIssues = useMemo(
    () => orderFeedIssues(filteredIssues, location.coordinates),
    [filteredIssues, location.coordinates],
  );

  // My Issues = issues reported by THIS citizen (server-authoritative userId).
  const myIssues = useMemo(
    () => issues.filter((i) => userId && i.reportedBy?.userId === userId),
    [issues, userId],
  );
  const orderedMyIssues = useMemo(
    () => orderFeedIssues(myIssues, location.coordinates),
    [myIssues, location.coordinates],
  );

  const detailIssue = useMemo(() => {
    if (!selectedIssue) return null;
    const selectedId = getIssueId(selectedIssue);
    return issues.find((iss) => matchesIssueId(iss, selectedId)) || selectedIssue;
  }, [selectedIssue, issues]);

  // Load issues from the backend on mount/identity change
  useEffect(() => {
    if (phase !== "app") return;
    let cancelled = false;
    async function loadBackendIssues() {
      setFeedStatus("loading");
      try {
        const fetchedIssues = await api.getIssues(pincode);
        if (cancelled) return;
        if (Array.isArray(fetchedIssues)) {
          setIssues(fetchedIssues);
        }
        setFeedStatus("loaded");
      } catch (err) {
        if (cancelled) return;
        setFeedStatus("error");
      }
    }
    loadBackendIssues();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, pincode, userId]);

  // Poll backend periodically so statuses/upvotes from other users stay live
  useEffect(() => {
    if (phase !== "app") return;
    const interval = setInterval(async () => {
      try {
        const fetchedIssues = await api.getIssues(pincode);
        if (Array.isArray(fetchedIssues)) {
          setIssues(fetchedIssues);
        }
      } catch (err) {}
    }, 15000);
    return () => clearInterval(interval);
  }, [phase, pincode, userId]);

  const refreshIssues = async () => {
    const fetchedIssues = await api.getIssues(pincode);
    if (Array.isArray(fetchedIssues)) {
      setIssues(fetchedIssues);
    }
    setFeedStatus("loaded");
  };

  // Real-time updates: on an authenticated session the socket joins the user's
  // scope rooms; each server event (own issue status change, upvote, SLA
  // breach, notification) triggers a silent refresh. Disconnects on logout.
  useEffect(() => {
    if (phase !== "app" || !userId) {
      disconnectSocket();
      return undefined;
    }
    connectSocket();
    const unsubscribe = subscribeSocket(() => {
      refreshIssues().catch(() => {});
    });
    return () => {
      unsubscribe();
      disconnectSocket();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, userId]);

  const safeRefreshIssues = async () => {
    try {
      await refreshIssues();
    } catch (err) {
      setFeedStatus("error");
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshIssues();
    } catch (err) {
      setFeedStatus("error");
    } finally {
      setRefreshing(false);
    }
  };

  // Upvote/toggle (identity from JWT; backend toggles per user). opts.asDuplicate
  // comes from the duplicate-check flow — the backend also bumps duplicateReports.
  const handleUpvoteIssue = async (issueId, opts = {}) => {
    if (!issueId || issueId === "undefined") return;
    const current = issues.find((iss) => matchesIssueId(iss, issueId));
    const wasUpvoted = !!current?.hasUpvoted;
    const nowUpvoted = !wasUpvoted;

    setIssues((prevIssues) =>
      prevIssues.map((iss) =>
        matchesIssueId(iss, issueId)
          ? {
              ...iss,
              hasUpvoted: nowUpvoted,
              upvotes: Math.max(0, (iss.upvotes || 0) + (nowUpvoted ? 1 : -1)),
            }
          : iss,
      ),
    );
    if (nowUpvoted) {
      setUser((prev) => (prev ? { ...prev, points: (prev.points || 0) + 5 } : prev));
    }
    try {
      await api.upvoteIssue(issueId, opts);
      await safeRefreshIssues();
      refreshProfile();
    } catch (err) {
      alert("Upvote failed — check that the backend is running.");
      await safeRefreshIssues();
    }
  };

  const handleAddComment = async (issueId, { text }) => {
    const res = await api.addComment(issueId, { text });
    setIssues((prevIssues) =>
      prevIssues.map((iss) =>
        matchesIssueId(iss, issueId)
          ? { ...iss, commentCount: (iss.commentCount || 0) + 1 }
          : iss,
      ),
    );
    try {
      await safeRefreshIssues();
    } catch (e) {}
    return res;
  };

  const handleFlagIssue = async (issueId, reason, note) => {
    const res = await api.flagIssue(issueId, { reason, note });
    if (res && res.error) {
      alert(res.error.message || "Flag failed.");
      throw new Error(res.error.message || "Flag failed");
    }
    // Mirror the server-side transition so every client shows "Flagged" right
    // away (the 15s poll + socket refresh converge it with the DB anyway).
    setIssues((prevIssues) =>
      prevIssues.map((iss) =>
        matchesIssueId(iss, issueId)
          ? {
              ...iss,
              status: "Flagged",
              flagCount: (iss.flagCount || 0) + 1,
            }
          : iss,
      ),
    );
    alert(t("detail.flagSubmitted"));
    try {
      await safeRefreshIssues();
    } catch (e) {}
    return res;
  };

  const handleSubmitReport = async (newIssue) => {
    try {
      const savedIssue = await api.createIssue(newIssue);
      setIssues((prev) => [savedIssue || newIssue, ...prev]);
      refreshProfile();
      await safeRefreshIssues();
      return savedIssue || newIssue;
    } catch (err) {
      alert("Report failed to save — check that the backend is running.");
      throw err;
    }
  };

  const handleUpdateStatus = async (issueId, status, note) => {
    if (!issueId || issueId === "undefined") return;
    setIssues((prevIssues) =>
      prevIssues.map((iss) =>
        matchesIssueId(iss, issueId)
          ? {
              ...iss,
              status,
              slaHoursRemaining:
                status === "Reported" ? iss.slaHoursTotal : iss.slaHoursRemaining,
            }
          : iss,
      ),
    );
    try {
      await api.updateIssueStatus(issueId, status, note);
      await safeRefreshIssues();
      refreshProfile();
    } catch (err) {
      alert("Status update failed — check that the backend is running.");
    }
  };

  const handleOpenNotificationIssue = useCallback(
    async (ticketId) => {
      const target = issues.find((iss) => matchesIssueId(iss, ticketId));
      setNotificationsOpen(false);
      if (target) {
        setSelectedIssue(target);
        return;
      }
      setIssueNotFound(`#${ticketId}`);
      try {
        const fetched = await api.getIssue(ticketId);
        setIssueNotFound(null);
        if (fetched) setSelectedIssue(fetched);
      } catch (err) {
        setIssueNotFound(`#${ticketId}`);
      }
    },
    [issues],
  );

  // Opening a popped issue detail from the Map tab remembers the issue so the
  // map bottom sheet returns once the detail is closed (continuity).
  const openIssueDetail = useCallback(
    (issue) => {
      if (!issue) return;
      if (activeTab === "map") setMapResumeIssue(issue);
      setSelectedIssue(issue);
    },
    [activeTab],
  );

  // Tab switching clears the remembered map sheet outside the Map tab.
  const handleTabSelect = useCallback((tab) => {
    if (tab !== "map") setMapResumeIssue(null);
    setActiveTab(tab);
  }, []);

  // Android hardware back closes the topmost overlay (issue detail, then
  // notifications, then not-found) instead of immediately exiting the app.
  useEffect(() => {
    if (!selectedIssue && !notificationsOpen && !issueNotFound) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (selectedIssue) setSelectedIssue(null);
      else if (notificationsOpen) setNotificationsOpen(false);
      else setIssueNotFound(null);
      return true;
    });
    return () => sub.remove();
  }, [selectedIssue, notificationsOpen, issueNotFound]);

  // --- Phase rendering ---
  if (phase === "booting") {
    return (
      <SafeAreaView style={styles.centered}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.bootText} className="text-primary">
          ForLok
        </Text>
      </SafeAreaView>
    );
  }

  if (phase === "language") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
        <LanguageSelectionScreen
          onSelect={(lang) => {
            setLanguage(lang);
            setPhase("auth");
          }}
          titleKey="auth.selectLanguage"
        />
      </SafeAreaView>
    );
  }

  if (phase === "auth") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
        <OnboardingScreen
          onAuthSuccess={handleAuthSuccess}
          sessionExpired={sessionExpired}
          detectedPincode={location.pincode}
          locationStatus={location.status}
          locationError={location.error}
          coordinates={location.coordinates}
          onRetryLocation={location.retry}
          onOpenSettings={location.openSettings}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />

      <Header
        pincode={pincode}
        userName={user?.name}
        onOpenNotifications={() => setNotificationsOpen(true)}
      />

      {offline && (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>
            {t("common.offline")} · {t("common.offlineSub")}
          </Text>
        </View>
      )}

      <View style={styles.bodyContainer}>
        {activeTab === "feed" && (
          <HomeScreen
            issues={orderedFeedIssues}
            totalIssues={issues.length}
            pincode={pincode}
            userName={user?.name}
            userPoint={location.coordinates}
            feedStatus={feedStatus}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            filters={issueFilters}
            onClearFilters={() => setIssueFilters(DEFAULT_ISSUE_FILTERS)}
            onShowMap={() => handleTabSelect("map")}
            onSelectIssue={setSelectedIssue}
            onUpvoteIssue={handleUpvoteIssue}
            onFlagIssue={handleFlagIssue}
            onReport={() => handleTabSelect("report")}
          />
        )}

        {activeTab === "map" && (
          <MapScreen
            issues={filteredIssues}
            totalIssues={issues.length}
            filters={issueFilters}
            onFiltersChange={setIssueFilters}
            onSelectIssue={openIssueDetail}
            resumeIssue={mapResumeIssue}
            onConsumeResume={() => setMapResumeIssue(null)}
            userLocation={location}
          />
        )}

        {activeTab === "report" && (
          <ReportIssueScreen
            existingIssues={issues}
            userName={user?.name}
            defaultPincode={pincode}
            coordinates={location.coordinates}
            locationStatus={location.status}
            locationError={location.error}
            onDetectLocation={location.refreshLocation}
            onSubmitReport={handleSubmitReport}
            onUpvoteIssue={handleUpvoteIssue}
            onCancel={() => handleTabSelect("feed")}
            onDone={() => handleTabSelect("feed")}
            onViewIssue={setSelectedIssue}
          />
        )}

        {activeTab === "my_issues" && (
          <HomeScreen
            issues={orderedMyIssues}
            totalIssues={myIssues.length}
            pincode={pincode}
            userName={user?.name}
            userPoint={location.coordinates}
            feedStatus={feedStatus}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            filters={DEFAULT_ISSUE_FILTERS}
            onSelectIssue={setSelectedIssue}
            onUpvoteIssue={handleUpvoteIssue}
            onFlagIssue={handleFlagIssue}
            onReport={() => handleTabSelect("report")}
          />
        )}

        {activeTab === "profile" && (
          <ProfileScreen
            user={user}
            userIssues={myIssues}
            onUpdateProfile={handleUpdateProfile}
            onChangeLanguage={setLanguage}
            onLogout={handleLogout}
          />
        )}

        {detailIssue && (
          <Overlay>
            <IssueDetailScreen
              issue={detailIssue}
              userName={user?.name}
              userId={userId}
              onBack={() => setSelectedIssue(null)}
              onUpvote={handleUpvoteIssue}
              onUpdateStatus={handleUpdateStatus}
              onAddComment={handleAddComment}
              onFlagIssue={handleFlagIssue}
            />
          </Overlay>
        )}

        {notificationsOpen && (
          <Overlay>
            <NotificationsScreen
              onClose={() => setNotificationsOpen(false)}
              onOpenIssue={handleOpenNotificationIssue}
            />
          </Overlay>
        )}

        {issueNotFound && (
          <Overlay>
            <IssueNotFoundScreen onClose={() => setIssueNotFound(null)} />
          </Overlay>
        )}
      </View>

      {!selectedIssue && !notificationsOpen && !issueNotFound && (
        <BottomNav activeTab={activeTab} onTabSelect={handleTabSelect} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  bodyContainer: { flex: 1, backgroundColor: COLORS.bg },
  detailOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: COLORS.bg,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.bg,
    gap: 12,
  },
  bootText: { ...FONTS.headlineMd },
  offlineBanner: {
    backgroundColor: COLORS.errorContainer,
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  offlineBannerText: {
    ...FONTS.labelMd,
    color: COLORS.onErrorContainer,
    textAlign: "center",
  },
});
