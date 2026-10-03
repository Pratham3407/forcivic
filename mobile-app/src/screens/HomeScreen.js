import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, Pressable, Animated } from 'react-native';
import SocialIssueCard from '../components/SocialIssueCard';
import FlagModal from '../components/FlagModal';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import IconButton from '../components/ui/IconButton';
import EmptyState, { LoadingState } from '../components/ui/EmptyState';
import {
  CircleAlert,
  CirclePlus,
  Funnel,
  Map as MapIcon,
  MapPinned,
  Search,
  User,
  X,
} from '../components/icons/lucide';
import { getIssueId, DEFAULT_ISSUE_FILTERS } from '../utils/issueFilters';
import { useI18n } from '../i18n/LanguageContext';
import { categoryLabel } from '../i18n';
import { useThemeColors } from '../theme/ThemeProvider';

// One-shot fade + rise for feed cards on first load (staggered by position).
// FlatList keys rows by issue id, so a periodic poll that returns the same ids
// does NOT remount this and does not re-fire the animation — only genuinely new
// cards animate in. The delay is capped so a long list does not leave the last
// rows waiting seconds to appear.
function FeedCard({ index, children }) {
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
  const colors = useThemeColors();

  return (
    <View>
      <View className="mb-4 flex-row items-start justify-between">
        <View className="flex-1">
          <Text className="text-headline text-base-content">
            {firstName ? `${t('home.greeting')}, ${firstName}` : t('home.greeting')}
          </Text>
          <View className="mt-1 flex-row items-center gap-1">
            <MapPinned size={14} color={colors.muted} />
            <Text className="text-body-sm text-muted">
              {pincode ? `${pincode} • ${t('home.wardArea')}` : t('home.detectingLocation')}
            </Text>
          </View>
        </View>
        <View className="h-12 w-12 items-center justify-center rounded-full border-2 border-primary-container bg-base-200">
          <User size={22} color={colors.primary} />
        </View>
      </View>

      {/* Search. The field is the header's focusable, which is exactly why this
          component type has to stay stable — see the note above. */}
      <Input
        value={search}
        onChangeText={onChangeSearch}
        placeholder={t('home.searchPlaceholder')}
        returnKeyType="search"
        containerClassName="mb-4"
        right={
          search.length > 0 ? (
            <IconButton
              icon={X}
              accessibilityLabel={t('common.close')}
              onPress={onClearSearch}
              size={18}
              className="-mr-2"
            />
          ) : (
            <Search size={20} color={colors.muted} />
          )
        }
      />

      <Button
        variant="filled"
        size="lg"
        fullWidth
        onPress={onReport}
        iconLeft={CirclePlus}
        label={t('home.reportCta')}
        className="mb-4"
      />

      {feedStatus === 'error' ? (
        <View className="mb-3 flex-row items-center gap-2 rounded-field bg-error-container px-3 py-2.5">
          <CircleAlert size={16} color={colors['error-container-content']} />
          <Text className="flex-1 text-label text-error-container-content">
            {t('home.errorBanner')}
          </Text>
        </View>
      ) : null}

      {hasActiveFilters ? (
        <View className="mb-3 flex-row items-center gap-1 rounded-field bg-primary-container py-1 pl-2 pr-1">
          <Pressable
            className="min-h-tap flex-1 flex-row items-center gap-2 py-1 pl-1 active:opacity-70"
            onPress={onShowMap}
            accessibilityRole="button"
            accessibilityLabel={`${t('home.activeFilters')}: ${filterSummary}`}
          >
            <Funnel size={15} color={colors['primary-container-content']} />
            <Text className="flex-1 text-label text-primary-container-content" numberOfLines={1}>
              {t('home.activeFilters')}: {filterSummary}
            </Text>
          </Pressable>
          <Button
            variant="text"
            size="sm"
            onPress={onClearFilters}
            label={t('map.clear')}
          />
        </View>
      ) : null}

      <View className="mb-3 flex-row items-center justify-between">
        <Text className="text-label text-muted">
          {t('home.resultsOf', { shown: shownCount, total: totalCount })}
        </Text>
        <Text className="text-label text-primary">{t('home.nearbyPriorityRecent')}</Text>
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

  // Every segment goes through t(). This previously interpolated the raw filter
  // value, so the summary read "Filters applied: high" on a Hindi feed.
  const filterSummary = [
    filters.status !== 'all'
      ? filters.status === 'open'
        ? t('home.filterStatusOpen')
        : filters.status
      : null,
    filters.priority !== 'all' ? priorityLabel(t, filters.priority) : null,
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
      return <LoadingState label={t('home.loadingFeed')} />;
    }
    if (hasActiveFilters) {
      return (
        <EmptyState
          icon={Funnel}
          title={t('map.noMatch')}
          subtitle={t('map.noMatchSub')}
          action={
            <Button variant="outline" onPress={onClearFilters} label={t('map.clear')} />
          }
        />
      );
    }
    return (
      <EmptyState
        icon={MapIcon}
        title={t('home.noIssues')}
        subtitle={t('home.noIssuesSub')}
        action={
          <Button variant="filled" onPress={onReport} label={t('home.reportCta')} />
        }
      />
    );
  };

  return (
    <View className="flex-1 bg-base-200">
      <FlatList
        data={visibleIssues}
        keyExtractor={(item, index) => getIssueId(item) || `feed-${index}`}
        renderItem={({ item, index }) => (
          <FeedCard index={index}>
            <SocialIssueCard
              issue={item}
              userPoint={userPoint}
              onPress={() => onSelectIssue(item)}
              onUpvote={() => onUpvoteIssue(getIssueId(item))}
              onFlag={() => setFlagTarget(item)}
            />
          </FeedCard>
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
        ListFooterComponent={<View className="h-6" />}
        refreshing={refreshing}
        onRefresh={onRefresh}
        contentContainerStyle={{ padding: 16, paddingTop: 8 }}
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

// Filter tier -> label. Written out rather than built as `map.priority${Cap}` so
// an unexpected tier degrades to its raw value instead of surfacing a raw i18n
// key to the user.
const PRIORITY_SUMMARY_KEYS = {
  high: 'map.priorityHigh',
  medium: 'map.priorityMedium',
  low: 'map.priorityLow',
};

function priorityLabel(t, value) {
  const key = PRIORITY_SUMMARY_KEYS[value];
  return key ? t(key) : value;
}