import React, { useMemo, useState, useEffect, useRef } from 'react';
import { View, Text, FlatList, TouchableOpacity, TextInput, ActivityIndicator, StyleSheet, Animated } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from '../components/Icon';
import SocialIssueCard from '../components/SocialIssueCard';
import FlagModal from '../components/FlagModal';
import { getIssueId } from '../utils/issueFilters';
import { DEFAULT_ISSUE_FILTERS } from '../utils/issueFilters';
import { useI18n } from '../i18n/LanguageContext';
import { categoryLabel } from '../i18n';

// One-shot fade + rise for feed cards on first load (staggered by position).
// Keyed by issue id, so periodic polls that keep the same keys do NOT re-fire
// the animation — only genuinely new cards animate in.
function AnimatedCard({ index, children }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    const delay = Math.min(index, 8) * 45;
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 260, delay, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 260, delay, useNativeDriver: true }),
    ]).start();
  }, [opacity, translateY, index]);

  return <Animated.View style={{ opacity, transform: [{ translateY }] }}>{children}</Animated.View>;
}

// The feed header — a stable module-level component, NOT an inline function.
// Passing ListHeaderComponent an inline function re-creates the component type
// on every render, so VirtualizedList remounts the header each keystroke and
// drops the search input's focus ("only one character at a time"). Keeping the
// type stable lets React reconcile the TextInput in place and preserve it.
function HomeHeader({
  firstName,
  pincode,
  search,
  onChangeSearch,
  onClearSearch,
  onReport,
  feedStatus,
  hasActiveFilters,
  filterSummary,
  shownCount,
  totalCount,
  onShowMap,
  onClearFilters,
}) {
  const { t } = useI18n();
  return (
    <View>
      <View style={styles.welcomeRow}>
        <View style={styles.welcomeText}>
          <Text style={styles.welcomeTitle}>{firstName ? `${t('home.greeting')}, ${firstName}` : t('home.greeting')}</Text>
          <View style={styles.locationRow}>
            <Icon name="near_me" size={14} color={COLORS.onSurfaceVariant} />
            <Text style={styles.locationText}>
              {pincode ? `${pincode} • Ward Area` : t('home.detectingLocation')}
            </Text>
          </View>
        </View>
        <View style={styles.avatar}>
          <Icon name="person" size={22} color={COLORS.primary} />
        </View>
      </View>

      <View style={[styles.searchBar, SHADOWS.card]}>
        <Icon name="search" size={20} color={COLORS.outline} />
        <TextInput
          style={styles.searchInput}
          placeholder={t('home.searchPlaceholder')}
          placeholderTextColor={COLORS.outline}
          value={search}
          onChangeText={onChangeSearch}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={onClearSearch} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Icon name="close" size={18} color={COLORS.outline} />
          </TouchableOpacity>
        )}
      </View>

      <TouchableOpacity style={styles.reportBtn} activeOpacity={0.85} onPress={onReport}>
        <Icon name="add_circle" size={26} color={COLORS.onPrimary} />
        <Text style={styles.reportBtnText}>{t('home.reportCta')}</Text>
      </TouchableOpacity>

      {feedStatus === 'error' && (
        <View style={styles.errorBanner}>
          <Icon name="report" size={16} color={COLORS.onErrorContainer} />
          <Text style={styles.errorBannerText}>
            {t('home.errorBanner')}
          </Text>
        </View>
      )}

      {hasActiveFilters && (
        <View style={styles.filterRow}>
          <TouchableOpacity style={styles.filterRowBody} activeOpacity={0.7} onPress={onShowMap}>
            <Icon name="filter_list" size={15} color={COLORS.primary} />
            <Text style={styles.filterRowText} numberOfLines={1}>
              {t('home.activeFilters')}: {filterSummary}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.filterRowClear}
            onPress={onClearFilters}
            activeOpacity={0.7}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Text style={styles.filterRowLink}>{t('map.clear')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.resultsRow}>
        <Text style={styles.resultsText}>
          {t('home.resultsOf', { shown: shownCount, total: totalCount })}
        </Text>
        <Text style={styles.sortNote}>{t('home.nearbyPriorityRecent')}</Text>
      </View>
    </View>
  );
}

// Social feed — the ONLY consumer of the pre-ordered, pre-filtered issue
// dataset (computed once in App.js). Local search is a thin client-side filter
// on top of that shared dataset; it never re-reads the backend.
export default function HomeScreen({
  issues = [],
  totalIssues = 0,
  pincode,
  userName = 'Citizen',
  userPoint = null,
  feedStatus = 'loaded',
  refreshing = false,
  onRefresh,
  filters = DEFAULT_ISSUE_FILTERS,
  onClearFilters,
  onShowMap,
  onSelectIssue,
  onUpvoteIssue,
  onFlagIssue,
  onReport,
}) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [flagTarget, setFlagTarget] = useState(null);
  const [flagSubmitting, setFlagSubmitting] = useState(false);

  const visibleIssues = useMemo(() => {
    if (!search) return issues;
    const q = search.toLowerCase();
    return issues.filter(
      (i) =>
        (i.title || '').toLowerCase().includes(q) ||
        (i.category || '').toLowerCase().includes(q) ||
        (i.pincode || '').includes(q) ||
        (i.locationName || '').toLowerCase().includes(q)
    );
  }, [issues, search]);

  const hasActiveFilters =
    filters.status !== 'all' || filters.priority !== 'all' || filters.category !== 'all';

  const filterSummary = [
    filters.status !== 'all' ? (filters.status === 'open' ? t('home.filterStatusOpen') : filters.status) : null,
    filters.priority !== 'all' ? filters.priority : null,
    filters.category !== 'all' ? categoryLabel(t, filters.category) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const firstName = String(userName || '').trim().split(' ')[0] || '';

  const handleFlag = async (reason, note) => {
    const issueId = flagTarget ? getIssueId(flagTarget) : null;
    if (!issueId) return;
    setFlagSubmitting(true);
    try {
      await onFlagIssue(issueId, reason, note);
    } catch (err) {
      // Alert already surfaced by the handler; just close.
    } finally {
      setFlagTarget(null);
      setFlagSubmitting(false);
    }
  };

  const renderEmpty = () => {
    if (feedStatus === 'loading' && issues.length === 0) {
      return (
        <View style={styles.empty}>
          <ActivityIndicator color={COLORS.primary} />
          <Text style={styles.emptyTitle}>{t('home.loadingFeed')}</Text>
        </View>
      );
    }
    if (hasActiveFilters) {
      return (
        <View style={styles.empty}>
          <Icon name="filter_list" size={40} color={COLORS.outlineVariant} />
          <Text style={styles.emptyTitle}>{t('map.noMatch')}</Text>
          <Text style={styles.emptySub}>{t('map.noMatchSub')}</Text>
          <TouchableOpacity style={styles.emptyBtn} onPress={onClearFilters} activeOpacity={0.85}>
            <Text style={styles.emptyBtnText}>{t('map.clear')}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={styles.empty}>
        <Icon name="map" size={40} color={COLORS.outlineVariant} />
        <Text style={styles.emptyTitle}>{t('home.noIssues')}</Text>
        <Text style={styles.emptySub}>{t('home.noIssuesSub')}</Text>
        <TouchableOpacity style={styles.emptyBtn} onPress={onReport} activeOpacity={0.85}>
          <Text style={styles.emptyBtnText}>{t('home.reportCta')}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <FlatList
        data={visibleIssues}
        keyExtractor={(item, index) => getIssueId(item) || `feed-${index}`}
        renderItem={({ item, index }) => (
          <AnimatedCard index={index}>
            <SocialIssueCard
              issue={item}
              userPoint={userPoint}
              onPress={() => onSelectIssue(item)}
              onUpvote={() => onUpvoteIssue(getIssueId(item))}
              onFlag={() => setFlagTarget(item)}
            />
          </AnimatedCard>
        )}
        ListHeaderComponent={
          <HomeHeader
            firstName={firstName}
            pincode={pincode}
            search={search}
            onChangeSearch={setSearch}
            onClearSearch={() => setSearch('')}
            onReport={onReport}
            feedStatus={feedStatus}
            hasActiveFilters={hasActiveFilters}
            filterSummary={filterSummary}
            shownCount={visibleIssues.length}
            totalCount={totalIssues}
            onShowMap={onShowMap}
            onClearFilters={onClearFilters}
          />
        }
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={<View style={{ height: 24 }} />}
        refreshing={refreshing}
        onRefresh={onRefresh}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />
      <FlagModal
        visible={!!flagTarget}
        issueTitle={flagTarget?.title}
        onClose={() => setFlagTarget(null)}
        onSubmit={handleFlag}
        submitting={flagSubmitting}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingTop: 8 },

  // Welcome
  welcomeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  welcomeText: { flex: 1 },
  welcomeTitle: { ...FONTS.headlineLgMobile, color: COLORS.onSurface },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  locationText: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant },
  avatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: COLORS.primaryFixed, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surfaceContainerHigh },

  // Search
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.surfaceContainerLowest, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: RADIUS.xl, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 16 },
  searchInput: { flex: 1, ...FONTS.bodyMd, color: COLORS.onSurface, paddingVertical: 0 },

  // Report CTA
  reportBtn: { height: 56, backgroundColor: COLORS.primary, borderRadius: RADIUS.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 16 },
  reportBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary, fontWeight: '700' },

  // Error banner
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.errorContainer, paddingHorizontal: 12, paddingVertical: 10, borderRadius: RADIUS.lg, marginBottom: 12 },
  errorBannerText: { ...FONTS.labelMd, color: COLORS.onErrorContainer, flex: 1 },

  // Filter summary
  filterRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.primaryFixed, paddingLeft: 4, paddingVertical: 4, paddingRight: 12, borderRadius: RADIUS.lg, marginBottom: 12 },
  filterRowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingVertical: 6 },
  filterRowText: { ...FONTS.labelMd, color: COLORS.primary, flex: 1 },
  filterRowClear: { paddingLeft: 12 },
  filterRowLink: { ...FONTS.labelMd, color: COLORS.primary, fontWeight: '700', textTransform: 'uppercase' },

  // Results strip
  resultsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  resultsText: { ...FONTS.labelMd, color: COLORS.outline },
  sortNote: { ...FONTS.labelMd, color: COLORS.primary, fontWeight: '700' },

  // Empty states
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { ...FONTS.headlineSm, color: COLORS.onSurface, textAlign: 'center' },
  emptySub: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, textAlign: 'center' },
  emptyBtn: { marginTop: 12, backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: RADIUS.xl },
  emptyBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary, fontWeight: '700' },
});
