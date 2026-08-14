import React, { useState, useEffect } from 'react';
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

export default function App() {
  const [isOnboarded, setIsOnboarded] = useState(false);
  const [userRole, setUserRole] = useState('civilian');
  const [pincode, setPincode] = useState('834001');
  const [activeTab, setActiveTab] = useState('feed');
  const [issues, setIssues] = useState(MOCK_ISSUES);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [user, setUser] = useState(MOCK_USER);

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

  // Upvote issue handler (optimistic update + API call)
  const handleUpvoteIssue = async (issueId) => {
    setIssues((prevIssues) =>
      prevIssues.map((iss) =>
        iss.id === issueId || iss.ticketId === issueId
          ? { ...iss, upvotes: (iss.upvotes || 1) + 1 }
          : iss
      )
    );
    setUser((prev) => ({ ...prev, points: prev.points + 5 }));
    await api.upvoteIssue(issueId);
  };

  // Submit new report handler (API call + local append)
  const handleSubmitReport = async (newIssue) => {
    const savedIssue = await api.createIssue(newIssue);
    setIssues((prev) => [savedIssue || newIssue, ...prev]);
    setUser((prev) => ({
      ...prev,
      points: prev.points + 25,
      verifiedReports: prev.verifiedReports + 1,
    }));
    setSelectedIssue(savedIssue || newIssue);
    setActiveTab('my_issues');
  };

  // Onboarding completion
  const handleOnboardingComplete = async (role, pin) => {
    setUserRole(role);
    setPincode(pin);
    const authRes = await api.verifyOtp('+91 98351 90214', 'Ananya Roy', pin);
    if (authRes.user) {
      setUser(authRes.user);
    }
    setIsOnboarded(true);
  };

  if (!isOnboarded) {
    return (
      <View style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
        <OnboardingScreen onComplete={handleOnboardingComplete} />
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
                issues={issues}
                pincode={pincode}
                onPincodeChange={setPincode}
                onSelectIssue={setSelectedIssue}
                onUpvoteIssue={handleUpvoteIssue}
              />
            )}

            {activeTab === 'map' && (
              <MapScreen
                issues={issues}
                onSelectIssue={setSelectedIssue}
              />
            )}

            {activeTab === 'report' && (
              <ReportIssueScreen
                existingIssues={issues}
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
