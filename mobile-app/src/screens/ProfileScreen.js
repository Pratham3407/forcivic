import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, TextInput, Alert, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import OptionPicker from '../components/OptionPicker';
import LanguageSelectionScreen from './LanguageSelectionScreen';
import { INDIAN_STATES, JHARKHAND_DISTRICTS } from '../shared/constants';
import { api } from '../services/api';
import { getCitiesCached } from '../utils/cityCache';
import { useI18n } from '../i18n/LanguageContext';

// Citizen profile with REAL server-authoritative data (points, verifiedReports,
// leaderboard, identity). Edit profile + language change + logout all live here.
export default function ProfileScreen({ user, userIssues = [], onUpdateProfile, onChangeLanguage, onLogout }) {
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

  // Merge the authenticated citizen into the live board and rank dynamically.
  // Entries are keyed by server id (leaderboard rows carry id now) so a user who
  // is already in their district's top-10 is NOT duplicated.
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
  const top3 = rankedList.slice(0, 3).map((e) => e.name).filter(Boolean);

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
    // A changed pincode also carries its canonical location. Resolve it (India
    // Post via the backend) and submit state/city/district alongside the pincode
    // — district stays a citizen choice, but choosing a pincode now confirms its
    // district rather than silently keeping a stale one.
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
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <View style={[styles.heroCard, SHADOWS.card]}>
          <View style={styles.avatarCircle}>
            <Icon name="person" size={32} color={COLORS.primary} />
          </View>
          <Text style={styles.userName}>{user?.name}</Text>
          <Text style={styles.userMeta}>
            +91 {user?.contact || ''} • {user?.city || district} ({user?.pincode || '—'})
          </Text>

          <LinearGradient
            colors={[COLORS.gradientStart, COLORS.gradientEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.scoreBanner}
          >
            <View style={styles.scoreBannerLeft}>
              <Text style={styles.scoreBannerLabel}>{t('profile.civicPoints').toUpperCase()}</Text>
              <Text style={styles.scoreBannerVal}>
                {user?.points || 0} {t('profile.pointsSuffix')}
              </Text>
            </View>
            {myRank > 0 && (
              <View style={styles.scoreBannerBadge}>
                <Icon name="verified" size={16} color={COLORS.onPrimaryContainer} />
                <Text style={styles.scoreBannerBadgeText}>
                  {t('profile.rankLeaderboard', { rank: myRank })}
                </Text>
              </View>
            )}
          </LinearGradient>

          <View style={styles.heroActions}>
            <TouchableOpacity style={styles.heroBtn} onPress={startEdit} activeOpacity={0.8}>
              <Icon name="edit" size={16} color={COLORS.primary} />
              <Text style={styles.heroBtnText}>{t('profile.editProfile')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.heroBtn} onPress={() => setShowLanguages(true)} activeOpacity={0.8}>
              <Icon name="translate" size={16} color={COLORS.primary} />
              <Text style={styles.heroBtnText}>{t('profile.changeLanguage')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.heroBtn} onPress={confirmLogout} activeOpacity={0.8}>
              <Icon name="logout" size={16} color={COLORS.error} />
              <Text style={[styles.heroBtnText, { color: COLORS.error }]}>{t('profile.logout')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Edit panel */}
        {editing && (
          <View style={[styles.editCard, SHADOWS.card]}>
            <Text style={styles.sectionHeading}>{t('profile.editProfile')}</Text>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('auth.fullName')}</Text>
              <TextInput
                style={styles.input}
                value={editName}
                onChangeText={setEditName}
                maxLength={80}
              />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('auth.pincode')}</Text>
              <TextInput
                style={styles.input}
                value={editPincode}
                onChangeText={(v) => setEditPincode(v.replace(/\D/g, '').slice(0, 6))}
                keyboardType="numeric"
                maxLength={6}
              />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('auth.state')}</Text>
              <TouchableOpacity style={styles.selectField} onPress={() => setPickerOpen('state')} activeOpacity={0.7}>
                <Text style={editState ? styles.selectText : styles.selectPlaceholder}>
                  {editState || t('auth.selectState')}
                </Text>
                <Icon name="arrow_drop_down" size={20} color={COLORS.onSurfaceVariant} />
              </TouchableOpacity>
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('auth.city')}</Text>
              <TouchableOpacity style={styles.selectField} onPress={openEditCityPicker} activeOpacity={0.7}>
                <Text style={editCity ? styles.selectText : styles.selectPlaceholder}>
                  {editCity || t('auth.selectCity')}
                </Text>
                <Icon name="arrow_drop_down" size={20} color={COLORS.onSurfaceVariant} />
              </TouchableOpacity>
              {editCityLoadError ? <Text style={styles.errorText}>{editCityLoadError}</Text> : null}
            </View>
            {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}
            <View style={styles.editActions}>
              <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={saveEdit} disabled={saving}>
                {saving ? (
                  <ActivityIndicator size="small" color={COLORS.onPrimary} />
                ) : (
                  <Text style={styles.saveBtnText}>{t('profile.saveChanges')}</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setEditing(false)}>
                <Text style={styles.cancelEditText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Metrics */}
        <View style={styles.metricsRow}>
          <View style={[styles.metricBox, SHADOWS.card]}>
            <Text style={styles.metricVal}>{user?.verifiedReports || 0}</Text>
            <Text style={styles.metricLabel}>{t('profile.verifiedReports')}</Text>
          </View>
          <View style={[styles.metricBox, SHADOWS.card]}>
            <Text style={styles.metricVal}>{userIssues.length}</Text>
            <Text style={styles.metricLabel}>{t('profile.totalSubmitted')}</Text>
          </View>
          <View style={[styles.metricBox, SHADOWS.card]}>
            <Text style={styles.metricVal}>{user?.points || 0}</Text>
            <Text style={styles.metricLabel}>{t('profile.civicPoints')}</Text>
          </View>
        </View>

        {/* Badges */}
        <Text style={styles.sectionHeading}>{t('profile.earnedBadges')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.badgeScroll}>
          {(user?.badges?.length ? user.badges : derivedBadges).map((b, i) => (
            <View key={i} style={[styles.badgeCard, SHADOWS.card]}>
              <View style={styles.badgeIconCircle}>
                <Icon name={b.icon || 'verified'} size={24} color={COLORS.primary} />
              </View>
              <Text style={styles.badgeTitle}>{b.title}</Text>
            </View>
          ))}
          {!(user?.badges?.length) && derivedBadges.length === 0 && (
            <View style={[styles.badgeCard, SHADOWS.card]}>
              <View style={styles.badgeIconCircle}>
                <Icon name="not_interested" size={24} color={COLORS.outline} />
              </View>
              <Text style={[styles.badgeTitle, { color: COLORS.outline }]}>—</Text>
            </View>
          )}
        </ScrollView>

        {/* Leaderboard */}
        <Text style={styles.sectionHeading}>
          {t('profile.districtLeaderboard', { district })}
        </Text>
        <View style={[styles.leaderboardCard, SHADOWS.card]}>
          {leaderboardStatus === 'loading' && (
            <View style={styles.leaderboardState}>
              <ActivityIndicator size="small" color={COLORS.primary} />
            </View>
          )}
          {leaderboardStatus === 'error' && (
            <View style={styles.leaderboardState}>
              <Text style={styles.leaderboardStateText}>{t('profile.leaderboardEmpty')}</Text>
            </View>
          )}
          {leaderboardStatus === 'loaded' &&
            (rankedList.length ? (
              rankedList.slice(0, 10).map((item) => (
                <View key={`${item.id || item.name}-${item.rank}`} style={[styles.leaderRow, item.isUser && styles.leaderRowUser]}>
                  <Text style={[styles.leaderRank, item.rank <= 3 && { color: COLORS.primary, fontWeight: '700' }]}>
                    #{item.rank}
                  </Text>
                  <View style={styles.leaderInfo}>
                    <Text style={[styles.leaderName, item.isUser && { fontWeight: '700', color: COLORS.primary }]}>
                      {item.name}
                    </Text>
                    <Text style={styles.leaderSub}>
                      {item.verified || 0} {t('profile.verifiedIssuesSuffix')}
                    </Text>
                  </View>
                  <Text style={styles.leaderPoints}>
                    {item.points || 0} {t('profile.pointsSuffix')}
                  </Text>
                </View>
              ))
            ) : (
              <View style={styles.leaderboardState}>
                <Text style={styles.leaderboardStateText}>{t('profile.leaderboardEmpty')}</Text>
              </View>
            ))}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Language picker overlay */}
      {showLanguages && (
        <View style={styles.languageOverlay}>
          <LanguageSelectionScreen
            onSelect={(lang) => {
              onChangeLanguage && onChangeLanguage(lang);
              setShowLanguages(false);
            }}
            titleKey="auth.selectLanguage"
          />
          <TouchableOpacity style={styles.languageClose} onPress={() => setShowLanguages(false)}>
            <Text style={styles.languageCloseText}>{t('common.close')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <OptionPicker
        visible={pickerOpen === 'state'}
        title={t('auth.selectState')}
        options={INDIAN_STATES}
        selected={editState}
        onSelect={(v) => {
          setEditState(v);
          setEditCity(''); // changing state must clear a stale city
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

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16 },
  heroCard: { backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 20, alignItems: 'center', marginBottom: 20 },
  avatarCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.primaryFixed, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  userName: { ...FONTS.headlineSm, color: COLORS.onSurface },
  userMeta: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 2, marginBottom: 16 },
  scoreBanner: { width: '100%', borderRadius: RADIUS.xl, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreBannerLeft: { gap: 2 },
  scoreBannerLabel: { ...FONTS.labelSm, color: COLORS.onPrimary, opacity: 0.8, letterSpacing: 1 },
  scoreBannerVal: { ...FONTS.headlineSm, color: COLORS.onPrimary, fontWeight: '700' },
  scoreBannerBadge: { backgroundColor: COLORS.primaryContainer, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.full, flexDirection: 'row', alignItems: 'center', gap: 6 },
  scoreBannerBadgeText: { ...FONTS.labelSm, color: COLORS.onPrimaryContainer },
  heroActions: { flexDirection: 'row', gap: 8, marginTop: 16, flexWrap: 'wrap', justifyContent: 'center' },
  heroBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.outlineVariant, backgroundColor: COLORS.surfaceContainerLow },
  heroBtnText: { ...FONTS.labelMd, color: COLORS.primary, fontWeight: '600' },
  editCard: { backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 16, gap: 12, marginBottom: 20 },
  fieldGroup: { gap: 6 },
  fieldLabel: { ...FONTS.labelLg, color: COLORS.onSurface },
  input: { backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingVertical: 10, ...FONTS.bodyLg, color: COLORS.onSurface },
  selectField: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingVertical: 12 },
  selectText: { ...FONTS.bodyLg, color: COLORS.onSurface },
  selectPlaceholder: { ...FONTS.bodyLg, color: COLORS.outline },
  errorText: { ...FONTS.labelSm, color: COLORS.error },
  editActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  saveBtn: { flex: 1, height: 44, backgroundColor: COLORS.primary, borderRadius: RADIUS.xl, alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary, fontWeight: '600' },
  cancelEditText: { ...FONTS.labelLg, color: COLORS.onSurfaceVariant },
  metricsRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  metricBox: { flex: 1, backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 14, alignItems: 'center' },
  metricVal: { ...FONTS.headlineSm, color: COLORS.primary, fontWeight: '700' },
  metricLabel: { ...FONTS.labelSm, color: COLORS.onSurfaceVariant, marginTop: 4, textAlign: 'center' },
  sectionHeading: { ...FONTS.headlineSm, color: COLORS.onSurface, marginBottom: 12 },
  badgeScroll: { marginBottom: 24, flexDirection: 'row' },
  badgeCard: { width: 130, backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, padding: 14, alignItems: 'center', marginRight: 12 },
  badgeIconCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primaryFixed, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  badgeTitle: { ...FONTS.labelLg, color: COLORS.onSurface, textAlign: 'center', fontSize: 13 },
  leaderboardCard: { backgroundColor: COLORS.surfaceContainerLowest, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.outlineVariant, overflow: 'hidden' },
  leaderboardState: { padding: 24, alignItems: 'center' },
  leaderboardStateText: { ...FONTS.bodyMd, color: COLORS.outline },
  leaderRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: 1, borderBottomColor: COLORS.outlineVariant + '40', gap: 12 },
  leaderRowUser: { backgroundColor: COLORS.primaryFixed + '20' },
  leaderRank: { ...FONTS.labelLg, color: COLORS.onSurfaceVariant, width: 28 },
  leaderInfo: { flex: 1, gap: 2 },
  leaderName: { ...FONTS.labelLg, color: COLORS.onSurface },
  leaderSub: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, fontSize: 12 },
  leaderPoints: { ...FONTS.labelLg, color: COLORS.primary, fontWeight: '700' },
  languageOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 20, backgroundColor: COLORS.bg },
  languageClose: { position: 'absolute', top: 40, right: 20, padding: 8 },
  languageCloseText: { ...FONTS.labelLg, color: COLORS.primary, fontWeight: '600' },
});
