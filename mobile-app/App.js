import React, { useState } from 'react';
import { StyleSheet, View, StatusBar, Platform } from 'react-native';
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

export default function App() {
  const [isOnboarded, setIsOnboarded] = useState(false);
  const [userRole, setUserRole] = useState('civilian');
  const [pincode, setPincode] = useState('834001');
  const [activeTab, setActiveTab] = useState('feed');
  const [issues, setIssues] = useState(MOCK_ISSUES);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [user, setUser] = useState(MOCK_USER);

  // Upvote issue handler
  const handleUpvoteIssue = (issueId) => {
    setIssues((prevIssues) =>
      prevIssues.map((iss) =>
        iss.id === issueId ? { ...iss, upvotes: iss.upvotes + 1 } : iss
      )
    );
    setUser((prev) => ({ ...prev, points: prev.points + 5 }));
  };

  // Submit new report handler
  const handleSubmitReport = (newIssue) => {
    setIssues((prev) => [newIssue, ...prev]);
    setUser((prev) => ({
      ...prev,
      points: prev.points + 25,
      verifiedReports: prev.verifiedReports + 1,
    }));
    setSelectedIssue(newIssue);
    setActiveTab('my_issues');
  };

  if (!isOnboarded) {
    return (
      <View style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
        <OnboardingScreen
          onComplete={(role, pin) => {
            setUserRole(role);
            setPincode(pin);
            setIsOnboarded(true);
          }}
        />
      </View>
    );
  }

  return (
    <View style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
      
      {/* Global ForLok Header */}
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
                issues={issues.filter(i => i.reportedBy?.pincode === pincode)}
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
