import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, Alert, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  User,
  Pencil,
  Languages,
  LogOut,
  ChevronDown,
  Award,
  ShieldCheck,
  CircleCheck,
  Construction,
  X,
} from '../components/icons/lucide';
import OptionPicker from '../components/OptionPicker';
import LanguageSelectionScreen from './LanguageSelectionScreen';
import { INDIAN_STATES, JHARKHAND_DISTRICTS } from '../shared/constants';
import { api } from '../services/api';
import { getCitiesCached } from '../utils/cityCache';
import { useI18n } from '../i18n/LanguageContext';
import { COLORS as colors } from '../constants/colors';

export default function ProfileScreen({
  user,
  userIssues = [],
  onUpdateProfile,
  onChangeLanguage,
  onLogout,
}) {
  const { t } = useI18n();

  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardStatus, setLeaderboardStatus] = useState('loading');
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(user?.name || '');
  const [editPincode, setEditPincode] = useState(user?.pincode || '');
  const [editCity, setEditCity] = useState(user?.city || '');
  const [editState, setEditState] = useState(user?.state || '');
  const [editCityOptions, setEditCityOptions] = useState([]);
  const [editCityLoading, setEditCityLoading] = useState(false);
  const [editCityLoadError, setEditCityLoadError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(null); // 'city' | 'state' | null
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [showLanguages, setShowLanguages] = useState(false);

  const district = user?.district || 'Ranchi';

  useEffect(() => {
    let mounted = true;
    setLeaderboardStatus('loading');
    api
      .getLeaderboard(district)
      .then((data) => {
        if (mounted && Array.isArray(data)) setLeaderboard(data);
        if (mounted) setLeaderboardStatus('loaded');
      })
      .catch(() => {
        if (mounted) setLeaderboardStatus('error');
      });
    return () => {
      mounted = false;
    };
  }, [district]);

  const rankedList = (() => {
    const base = Array.isArray(leaderboard) ? leaderboard : [];
    const map = new Map(base.map((e) => [e.id || e.name, { ...e, isUser: false }]));
    map.set(user?.id || user?.name, {
      id: user?.id,
      name: user?.name,
      points: user?.points || 0,
      verified: user?.verifiedReports || 0,
      district,
      isUser: true,
    });
    return Array.from(map.values())
      .sort((a, b) => (b.points || 0) - (a.points || 0))
      .map((e, idx) => ({ ...e, rank: idx + 1 }));
  })();

  const myRank = (rankedList.find((e) => e.isUser) || {}).rank || 0;

  const derivedBadges = (() => {
    const badges = [];
    if ((user?.verifiedReports || 0) >= 1) badges.push({ title: 'Verified Spotter', icon: 'check_circle' });
    if ((user?.points || 0) >= 50) badges.push({ title: 'Civic Guardian', icon: 'verified_user' });
    if ((user?.points || 0) >= 100) badges.push({ title: 'Pothole Sentinel', icon: 'construction' });
    return badges;
  })();

  const openEditCityPicker = async () => {
    setEditCityLoadError('');
    if (!editState) {
      setEditCityLoadError(t('auth.selectStateFirst'));
      return;
    }
    setPickerOpen('city');
    setEditCityLoading(true);
    setEditCityOptions([]);
    try {
      setEditCityOptions(await getCitiesCached(editState));
    } catch {
      setEditCityLoadError(t('auth.cityLoadFailed'));
    } finally {
      setEditCityLoading(false);
    }
  };

  const startEdit = () => {
    setEditName(user?.name || '');
    setEditPincode(user?.pincode || '');
    setEditCity(user?.city || '');
    setEditState(user?.state || '');
    setEditCityOptions([]);
    setEditCityLoadError('');
    setSaveError('');
    setEditing(true);
  };

  const saveEdit = async () => {
    setSaving(true);
    setSaveError('');
    let resolved = null;
    const pinChanged = !!editPincode.trim() && editPincode.trim() !== user?.pincode;
    if (pinChanged) {
      try {
        resolved = await api.lookupPincode(editPincode.trim());
      } catch {
        resolved = null;
      }
    }
    const nextState =
      editState && editState !== user?.state ? editState : resolved?.state || user?.state || '';
    const nextCity =
      editCity && editCity !== user?.city ? editCity : resolved?.city || user?.city || '';
    const nextDistrict =
      resolved?.district && JHARKHAND_DISTRICTS.includes(resolved.district)
        ? resolved.district
        : user?.district || '';

    const patch = {};
    if (editName.trim() && editName.trim() !== user?.name) patch.name = editName.trim();
    if (pinChanged) patch.pincode = editPincode.trim();
    if (nextState && nextState !== user?.state) patch.state = nextState;
    if (nextCity && nextCity !== user?.city) patch.city = nextCity;
    if (nextDistrict && nextDistrict !== user?.district) patch.district = nextDistrict;
    try {
      await onUpdateProfile(patch);
      setEditing(false);
    } catch (err) {
      setSaveError(err?.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert(t('auth.logout'), t('profile.logoutConfirm'), [
      { text: t('profile.logoutCancel'), style: 'cancel' },
      { text: t('profile.logoutYes'), style: 'destructive', onPress: onLogout },
    ]);
  };

  return (
    <View className="flex-1 bg-base-100">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 88 }} showsVerticalScrollIndicator={false}>
        {/* Hero Card */}
        <View className="mb-5 items-center rounded-sheet border border-base-300 bg-base-100 p-5 shadow-sm">
          <View className="mb-3 h-16 w-16 items-center justify-center rounded-full bg-primary-container">
            <User size={32} color={colors.primary} />
          </View>
          <Text className="text-title text-base-content">{user?.name}</Text>
          <Text className="mb-4 mt-0.5 text-body text-muted">
            +91 {user?.contact || ''} • {user?.city || district} ({user?.pincode || '—'})
          </Text>

          <LinearGradient
            colors={[colors.primary, colors.secondary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            className="w-full flex-row items-center justify-between rounded-box p-4"
          >
            <View className="gap-0.5">
              <Text className="text-eyebrow font-bold tracking-wider text-primary-content/80">
                {t('profile.civicPoints').toUpperCase()}
              </Text>
              <Text className="text-title font-bold text-primary-content">
                {user?.points || 0} {t('profile.pointsSuffix')}
              </Text>
            </View>
            {myRank > 0 && (
              <View className="flex-row items-center gap-1.5 rounded-full bg-primary-container px-3 py-1.5">
                <CircleCheck size={16} color={colors['primary-container-content']} />
                <Text className="text-eyebrow font-semibold text-primary-container-content">
                  {t('profile.rankLeaderboard', { rank: myRank })}
                </Text>
              </View>
            )}
          </LinearGradient>

          {/* Hero Actions */}
          <View className="mt-4 flex-row flex-wrap justify-center gap-2">
            <Pressable
              className="flex-row items-center gap-1.5 rounded-full border border-base-300 bg-base-200 px-3 py-2 active:bg-base-300"
              onPress={startEdit}
              accessibilityRole="button"
              accessibilityLabel={t('profile.editProfile')}
            >
              <Pencil size={15} color={colors.primary} />
              <Text className="text-label font-semibold text-primary">{t('profile.editProfile')}</Text>
            </Pressable>
            <Pressable
              className="flex-row items-center gap-1.5 rounded-full border border-base-300 bg-base-200 px-3 py-2 active:bg-base-300"
              onPress={() => setShowLanguages(true)}
              accessibilityRole="button"
              accessibilityLabel={t('profile.changeLanguage')}
            >
              <Languages size={15} color={colors.primary} />
              <Text className="text-label font-semibold text-primary">{t('profile.changeLanguage')}</Text>
            </Pressable>
            <Pressable
              className="flex-row items-center gap-1.5 rounded-full border border-error/30 bg-error/10 px-3 py-2 active:bg-error/20"
              onPress={confirmLogout}
              accessibilityRole="button"
              accessibilityLabel={t('profile.logout')}
            >
              <LogOut size={15} color={colors.error} />
              <Text className="text-label font-semibold text-error">{t('profile.logout')}</Text>
            </Pressable>
          </View>
        </View>

        {/* Edit Panel */}
        {editing && (
          <View className="mb-5 gap-3 rounded-sheet border border-base-300 bg-base-100 p-4 shadow-sm">
            <Text className="text-title text-base-content">{t('profile.editProfile')}</Text>
            <View className="gap-1.5">
              <Text className="text-label text-base-content">{t('auth.fullName')}</Text>
              <TextInput
                className="rounded-field border border-base-300 bg-base-100 px-3.5 py-2.5 text-body text-base-content"
                value={editName}
                onChangeText={setEditName}
                maxLength={80}
              />
            </View>
            <View className="gap-1.5">
              <Text className="text-label text-base-content">{t('auth.pincode')}</Text>
              <TextInput
                className="rounded-field border border-base-300 bg-base-100 px-3.5 py-2.5 text-body text-base-content"
                value={editPincode}
                onChangeText={(v) => setEditPincode(v.replace(/\D/g, '').slice(0, 6))}
                keyboardType="numeric"
                maxLength={6}
              />
            </View>
            <View className="gap-1.5">
              <Text className="text-label text-base-content">{t('auth.state')}</Text>
              <Pressable
                className="flex-row items-center justify-between rounded-field border border-base-300 bg-base-100 px-3.5 py-3"
                onPress={() => setPickerOpen('state')}
              >
                <Text className={editState ? 'text-body text-base-content' : 'text-body text-muted'}>
                  {editState || t('auth.selectState')}
                </Text>
                <ChevronDown size={18} color={colors.muted} />
              </Pressable>
            </View>
            <View className="gap-1.5">
              <Text className="text-label text-base-content">{t('auth.city')}</Text>
              <Pressable
                className="flex-row items-center justify-between rounded-field border border-base-300 bg-base-100 px-3.5 py-3"
                onPress={openEditCityPicker}
              >
                <Text className={editCity ? 'text-body text-base-content' : 'text-body text-muted'}>
                  {editCity || t('auth.selectCity')}
                </Text>
                <ChevronDown size={18} color={colors.muted} />
              </Pressable>
              {editCityLoadError ? (
                <Text className="text-eyebrow text-error">{editCityLoadError}</Text>
              ) : null}
            </View>
            {saveError ? <Text className="text-eyebrow text-error">{saveError}</Text> : null}
            <View className="mt-1 flex-row items-center gap-4">
              <Pressable
                className={
                  saving
                    ? 'h-11 flex-1 items-center justify-center rounded-field bg-primary opacity-60'
                    : 'h-11 flex-1 items-center justify-center rounded-field bg-primary active:opacity-90'
                }
                onPress={saveEdit}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={t('profile.saveChanges')}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={colors['primary-content']} />
                ) : (
                  <Text className="text-label font-bold text-primary-content">
                    {t('profile.saveChanges')}
                  </Text>
                )}
              </Pressable>
              <Pressable onPress={() => setEditing(false)} accessibilityRole="button">
                <Text className="text-label text-muted">{t('common.cancel')}</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Metrics Row */}
        <View className="mb-6 flex-row gap-3">
          <View className="flex-1 items-center rounded-box border border-base-300 bg-base-100 p-3.5 shadow-sm">
            <Text className="text-title font-bold text-primary">{user?.verifiedReports || 0}</Text>
            <Text className="mt-1 text-center text-eyebrow text-muted">{t('profile.verifiedReports')}</Text>
          </View>
          <View className="flex-1 items-center rounded-box border border-base-300 bg-base-100 p-3.5 shadow-sm">
            <Text className="text-title font-bold text-primary">{userIssues.length}</Text>
            <Text className="mt-1 text-center text-eyebrow text-muted">{t('profile.totalSubmitted')}</Text>
          </View>
          <View className="flex-1 items-center rounded-box border border-base-300 bg-base-100 p-3.5 shadow-sm">
            <Text className="text-title font-bold text-primary">{user?.points || 0}</Text>
            <Text className="mt-1 text-center text-eyebrow text-muted">{t('profile.civicPoints')}</Text>
          </View>
        </View>

        {/* Badges */}
        <Text className="mb-3 text-title text-base-content">{t('profile.earnedBadges')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-6 flex-row">
          {(user?.badges?.length ? user.badges : derivedBadges).map((b, i) => (
            <View
              key={i}
              className="mr-3 w-32 items-center rounded-box border border-base-300 bg-base-100 p-3.5 shadow-sm"
            >
              <View className="mb-2 h-11 w-11 items-center justify-center rounded-full bg-primary-container">
                <Award size={22} color={colors.primary} />
              </View>
              <Text className="text-center text-eyebrow font-semibold text-base-content">{b.title}</Text>
            </View>
          ))}
          {!(user?.badges?.length) && derivedBadges.length === 0 && (
            <View className="w-32 items-center rounded-box border border-base-300 bg-base-100 p-3.5">
              <Text className="text-center text-body text-muted">—</Text>
            </View>
          )}
        </ScrollView>

        {/* Leaderboard */}
        <Text className="mb-3 text-title text-base-content">
          {t('profile.districtLeaderboard', { district })}
        </Text>
        <View className="overflow-hidden rounded-box border border-base-300 bg-base-100 shadow-sm">
          {leaderboardStatus === 'loading' && (
            <View className="items-center py-6">
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          )}
          {leaderboardStatus === 'error' && (
            <View className="items-center py-6">
              <Text className="text-body text-muted">{t('profile.leaderboardEmpty')}</Text>
            </View>
          )}
          {leaderboardStatus === 'loaded' &&
            (rankedList.length ? (
              rankedList.slice(0, 10).map((item) => (
                <View
                  key={`${item.id || item.name}-${item.rank}`}
                  className={
                    item.isUser
                      ? 'flex-row items-center gap-3 border-b border-base-300 bg-primary/10 p-3.5'
                      : 'flex-row items-center gap-3 border-b border-base-300 p-3.5'
                  }
                >
                  <Text
                    className={
                      item.rank <= 3
                        ? 'w-7 text-label font-bold text-primary'
                        : 'w-7 text-label text-muted'
                    }
                  >
                    #{item.rank}
                  </Text>
                  <View className="flex-1 gap-0.5">
                    <Text
                      className={
                        item.isUser
                          ? 'text-label font-bold text-primary'
                          : 'text-label text-base-content'
                      }
                    >
                      {item.name}
                    </Text>
                    <Text className="text-eyebrow text-muted">
                      {item.verified || 0} {t('profile.verifiedIssuesSuffix')}
                    </Text>
                  </View>
                  <Text className="text-label font-bold text-primary">
                    {item.points || 0} {t('profile.pointsSuffix')}
                  </Text>
                </View>
              ))
            ) : (
              <View className="items-center py-6">
                <Text className="text-body text-muted">{t('profile.leaderboardEmpty')}</Text>
              </View>
            ))}
        </View>
      </ScrollView>

      {/* Language Picker Overlay */}
      {showLanguages && (
        <View className="absolute inset-0 z-20 bg-base-100">
          <LanguageSelectionScreen
            onSelect={(lang) => {
              if (onChangeLanguage) onChangeLanguage(lang);
              setShowLanguages(false);
            }}
            titleKey="auth.selectLanguage"
          />
          <Pressable
            className="absolute right-5 top-10 p-2"
            onPress={() => setShowLanguages(false)}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
            <Text className="text-label font-bold text-primary">{t('common.close')}</Text>
          </Pressable>
        </View>
      )}

      <OptionPicker
        visible={pickerOpen === 'state'}
        title={t('auth.selectState')}
        options={INDIAN_STATES}
        selected={editState}
        onSelect={(v) => {
          setEditState(v);
          setEditCity('');
          setEditCityOptions([]);
          setEditCityLoadError('');
        }}
        onClose={() => setPickerOpen(null)}
      />
      <OptionPicker
        visible={pickerOpen === 'city'}
        title={t('auth.selectCity')}
        options={editCityOptions}
        selected={editCity}
        loading={editCityLoading}
        loadingText={t('common.loading')}
        emptyText={editCityLoadError || t('auth.cityLoadFailed')}
        onSelect={setEditCity}
        onClose={() => setPickerOpen(null)}
      />
    </View>
  );
}
