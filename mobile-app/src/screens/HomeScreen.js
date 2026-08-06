import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Image, TextInput, Platform } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import { CATEGORIES } from '../shared/constants';
import PriorityChip from '../components/PriorityChip';
import StatusBadge from '../components/StatusBadge';
import Icon from '../components/Icon';

export default function HomeScreen({ issues, onSelectIssue, onUpvoteIssue }) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = issues.filter((issue) => {
    const matchCat = selectedCategory === 'all' || issue.categoryId === selectedCategory;
    const matchSearch =
      !searchQuery ||
      issue.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      issue.locationName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      issue.id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  const renderCategoryChip = ({ item }) => {
    const isActive = selectedCategory === item.id;
    return (
      <TouchableOpacity
        style={[styles.catChip, isActive && styles.catChipActive]}
        onPress={() => setSelectedCategory(item.id)}
        activeOpacity={0.8}
      >
        <Text style={[styles.catText, isActive && styles.catTextActive]}>{item.name}</Text>
      </TouchableOpacity>
    );
  };

  const renderIssue = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => onSelectIssue(item)}
      activeOpacity={0.92}
    >
      {/* Card Header */}
      <View style={styles.cardHeader}>
        <View style={styles.cardMeta}>
          <Text style={styles.ticketId}>{item.id}</Text>
          <View style={styles.catTag}>
            <Text style={styles.catTagText}>{item.category}</Text>
          </View>
        </View>
        <PriorityChip score={item.priorityScore} isSafetyHazard={item.isSafetyHazard} />
      </View>

      {/* Title & Location */}
      <Text style={styles.cardTitle}>{item.title}</Text>
      <View style={styles.locationRow}>
        <Icon name="pin" size={12} />
        <Text style={styles.locationText}>{item.locationName}</Text>
      </View>

      {/* Image */}
      {item.photoUrl ? (
        <Image source={{ uri: item.photoUrl }} style={styles.cardImage} resizeMode="cover" />
      ) : null}

      {/* Description */}
      <Text style={styles.cardDesc} numberOfLines={2}>{item.description}</Text>

      {/* Footer */}
      <View style={styles.cardFooter}>
        <StatusBadge status={item.status} />
        <View style={styles.footerRight}>
          <View style={styles.slaBox}>
            <Icon name="clock" size={11} />
            <Text style={styles.slaText}>{item.slaHoursRemaining}h left</Text>
          </View>
          <TouchableOpacity
            style={styles.upvoteBtn}
            onPress={() => onUpvoteIssue(item.id)}
            activeOpacity={0.7}
          >
            <Text style={styles.upvoteArrow}>▲</Text>
            <Text style={styles.upvoteCount}>{item.upvotes}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Search */}
      <View style={styles.searchContainer}>
        <View style={styles.searchRow}>
          <Icon name="search" size={14} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search issues, areas, or ticket IDs..."
            placeholderTextColor={COLORS.textLow}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      {/* Category Filter */}
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={[{ id: 'all', name: 'All' }, ...CATEGORIES]}
        keyExtractor={(i) => i.id}
        renderItem={renderCategoryChip}
        contentContainerStyle={styles.catList}
        style={styles.catScroll}
      />

      {/* Issues */}
      <FlatList
        data={filtered}
        keyExtractor={(i) => i.id}
        renderItem={renderIssue}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={{ fontSize: 36 }}>🔍</Text>
            <Text style={styles.emptyTitle}>No Issues Found</Text>
            <Text style={styles.emptyDesc}>Adjust your filter or search query</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slateBorder,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceDim,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'web' ? 8 : 0,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: COLORS.textHigh, paddingVertical: 8 },
  catScroll: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slateBorder,
    flexGrow: 0,
  },
  catList: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceDim,
  },
  catChipActive: { backgroundColor: COLORS.primary },
  catText: { fontSize: 12, color: COLORS.textMid, ...FONTS.bodyMedium },
  catTextActive: { color: COLORS.lime, ...FONTS.titleBold },
  listContent: { padding: 16, gap: 14, paddingBottom: 30 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.slateBorder,
    ...SHADOWS.card,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  cardMeta: { gap: 4 },
  ticketId: { fontSize: 10, fontFamily: 'monospace', color: COLORS.textLow, ...FONTS.captionBold },
  catTag: {
    backgroundColor: COLORS.primary + '0D',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    alignSelf: 'flex-start',
  },
  catTagText: { fontSize: 11, color: COLORS.primary, ...FONTS.titleBold },
  cardTitle: { fontSize: 15, color: COLORS.textHigh, ...FONTS.headlineBold, marginBottom: 4 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 10 },
  locationText: { fontSize: 12, color: COLORS.textMid, ...FONTS.bodyMedium },
  cardImage: { width: '100%', height: 170, borderRadius: RADIUS.md, marginBottom: 10 },
  cardDesc: { fontSize: 12, color: COLORS.textMid, lineHeight: 18, marginBottom: 12 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceDim,
  },
  footerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.warningBg,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  slaText: { fontSize: 11, color: COLORS.warning, ...FONTS.titleBold },
  upvoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
  },
  upvoteArrow: { color: COLORS.success, fontSize: 12, ...FONTS.headlineBold },
  upvoteCount: { color: COLORS.success, fontSize: 12, ...FONTS.headlineBold },
  emptyBox: { padding: 50, alignItems: 'center' },
  emptyTitle: { fontSize: 16, color: COLORS.textHigh, ...FONTS.titleBold, marginTop: 10 },
  emptyDesc: { fontSize: 13, color: COLORS.textLow, marginTop: 4 },
});
