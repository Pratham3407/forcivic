import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, StatusBar } from 'react-native';
import Header from './src/components/Header';
import BottomNav from './src/components/BottomNav';
import OnboardingScreen from './src/screens/OnboardingScreen';
import HomeScreen from './src/screens/HomeScreen';
import MapScreen from './src/screens/MapScreen';
import ReportIssueScreen from './src/screens/ReportIssueScreen';
import IssueDetailScreen from './src/screens/IssueDetailScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import { MOCK_ISSUES, MOCK_USER } from './src/data/mockIssues';
import { COLORS } from './src/theme/colors';
import { api } from './src/services/api';
import { useUserLocation } from './src/hooks/useUserLocation';
import { filterIssues, DEFAULT_ISSUE_FILTERS } from './src/utils/issueFilters';

export default function App() {
  const location = useUserLocation();
  const [isOnboarded, setIsOnboarded] = useState(false);
  const [userRole, setUserRole] = useState('civilian');
  const [pincode, setPincode] = useState('');
  const [activeTab, setActiveTab] = useState('feed');
  const [issues, setIssues] = useState(MOCK_ISSUES);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [user, setUser] = useState(MOCK_USER);
  const [issueFilters, setIssueFilters] = useState(DEFAULT_ISSUE_FILTERS);

  // Single source of truth for filtering: ONE filtered dataset drives BOTH the
  // feed issue list and the map markers. Screens never re-filter independently.
  const filteredIssues = useMemo(() => filterIssues(issues, issueFilters), [issues, issueFilters]);

  // Location is the source of truth for the pincode: once reverse geocoding
  // yields a valid pincode, propagate it through the existing app-wide state so
  // every consumer (Header, feed, report, profile) updates automatically.
  useEffect(() => {
    if (location.pincode && location.pincode !== pincode) {
      setPincode(location.pincode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pincode]);

  // Load issues from backend API on mount or pincode change
  useEffect(() => {
    async function loadBackendIssues() {
      const fetchedIssues = await api.getIssues(pincode);
      if (fetchedIssues && Array.isArray(fetchedIssues) && fetchedIssues.length > 0) {
        setIssues(fetchedIssues);
      }
    }
    loadBackendIssues();
  }, [pincode]);

  // Poll backend periodically so statuses/upvotes from other users stay live
  useEffect(() => {
    const interval = setInterval(async () => {
      const fetchedIssues = await api.getIssues(pincode);
      if (fetchedIssues && Array.isArray(fetchedIssues) && fetchedIssues.length > 0) {
        setIssues(fetchedIssues);
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [pincode]);

  // Re-sync issues with the DB after any mutation (never wipe the list on an empty result)
  const refreshIssues = async () => {
    const fetchedIssues = await api.getIssues(pincode);
    if (fetchedIssues && Array.isArray(fetchedIssues) && fetchedIssues.length > 0) {
      setIssues(fetchedIssues);
    }
  };

  // Upvote issue handler (optimistic update + API call + resync)
  const handleUpvoteIssue = async (issueId) => {
    if (!issueId || issueId === 'undefined') return;
    setIssues((prevIssues) =>
      prevIssues.map((iss) =>
        iss.id === issueId || iss.ticketId === issueId || iss._id === issueId
          ? { ...iss, upvotes: (iss.upvotes || 1) + 1 }
          : iss
      )
    );
    setUser((prev) => ({ ...prev, points: prev.points + 5 }));
    try {
      await api.upvoteIssue(issueId);
      await refreshIssues();
    } catch (err) {
      alert('Upvote failed — check that the backend is running.');
    }
  };

  // Submit new report handler (API call + resync)
  const handleSubmitReport = async (newIssue) => {
    try {
      const savedIssue = await api.createIssue(newIssue);
      setIssues((prev) => [savedIssue || newIssue, ...prev]);
      setUser((prev) => ({
        ...prev,
        points: prev.points + 25,
        verifiedReports: prev.verifiedReports + 1,
      }));
      setSelectedIssue(savedIssue || newIssue);
      setActiveTab('my_issues');
      await refreshIssues();
    } catch (err) {
      alert('Report failed to save — check that the backend is running.');
    }
  };

  // Onboarding completion (phone + pincode validated on OnboardingScreen)
  const handleOnboardingComplete = async (phone, pin) => {
    setPincode(pin);
    try {
      const authRes = await api.verifyOtp(phone, 'Ananya Roy', pin);
      if (authRes.user) {
        setUser({ ...authRes.user, contact: authRes.user.contact || `+91 ${phone}` });
      } else {
        setUser((prev) => ({ ...prev, contact: `+91 ${phone}`, pincode: pin }));
      }
    } catch (err) {
      // Backend offline — proceed with a local profile
      setUser((prev) => ({ ...prev, contact: `+91 ${phone}`, pincode: pin }));
    }
    setIsOnboarded(true);
  };

  if (!isOnboarded) {
    return (
      <View style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
        <OnboardingScreen
          onComplete={handleOnboardingComplete}
          detectedPincode={location.pincode}
          locationStatus={location.status}
          locationError={location.error}
          onRetryLocation={location.retry}
          onOpenSettings={location.openSettings}
        />
      </View>
    );
  }

  return (
    <View style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />

      {/* Global ForCivic Header */}
      <Header
        pincode={pincode}
        role={userRole}
        onRoleToggle={() => setUserRole(userRole === 'civilian' ? 'district_admin' : 'civilian')}
      />

      {/* Dynamic Screen View */}
      <View style={styles.bodyContainer}>
        {selectedIssue ? (
          <IssueDetailScreen
            issue={selectedIssue}
            onBack={() => setSelectedIssue(null)}
            onUpvote={handleUpvoteIssue}
          />
        ) : (
          <>
            {activeTab === 'feed' && (
              <HomeScreen
                issues={filteredIssues}
                pincode={pincode}
                onPincodeChange={setPincode}
                onSelectIssue={setSelectedIssue}
                onUpvoteIssue={handleUpvoteIssue}
                onReport={() => setActiveTab('report')}
              />
            )}

            {activeTab === 'map' && (
              <MapScreen
                issues={filteredIssues}
                totalIssues={issues.length}
                filters={issueFilters}
                onFiltersChange={setIssueFilters}
                onSelectIssue={setSelectedIssue}
                userLocation={location}
              />
            )}

            {activeTab === 'report' && (
              <ReportIssueScreen
                existingIssues={issues}
                userName={user.name}
                defaultPincode={pincode}
                coordinates={location.coordinates}
                locationStatus={location.status}
                locationError={location.error}
                onDetectLocation={location.refreshLocation}
                onSubmitReport={handleSubmitReport}
                onCancel={() => setActiveTab('feed')}
              />
            )}

            {activeTab === 'my_issues' && (
              <HomeScreen
                issues={issues.filter((i) => (i.reportedBy?.pincode || i.pincode) === pincode)}
                pincode={pincode}
                onPincodeChange={setPincode}
                onSelectIssue={setSelectedIssue}
                onUpvoteIssue={handleUpvoteIssue}
                onReport={() => setActiveTab('report')}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileScreen
                user={{ ...user, role: userRole, pincode: pincode }}
                userIssues={issues}
              />
            )}
          </>
        )}
      </View>

      {/* Global Bottom Navigation */}
      {!selectedIssue && (
        <BottomNav activeTab={activeTab} onTabSelect={setActiveTab} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primary,
  },
  bodyContainer: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
});
