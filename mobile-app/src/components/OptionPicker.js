import React from 'react';
import { Modal, View, Text, TouchableOpacity, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme/colors';
import Icon from './Icon';

// Simple modal list picker (no external dependency). Used for the user-chosen
// state/city fields on signup and profile edit. Supports async option lists
// (loading spinner) and an empty/error message.
export default function OptionPicker({
  visible,
  title,
  options = [],
  selected,
  onSelect,
  onClose,
  loading = false,
  loadingText = 'Loading…',
  emptyText = '',
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity style={styles.sheet} activeOpacity={1}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Icon name="close" size={18} color={COLORS.onSurfaceVariant} />
            </TouchableOpacity>
          </View>
          {loading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.stateText}>{loadingText}</Text>
            </View>
          ) : (
            <FlatList
              data={options}
              keyExtractor={(item) => item}
              style={styles.list}
              ListEmptyComponent={
                emptyText ? (
                  <View style={styles.stateBox}>
                    <Text style={styles.stateText}>{emptyText}</Text>
                  </View>
                ) : null
              }
              renderItem={({ item }) => {
                const isSelected = item === selected;
                return (
                  <TouchableOpacity
                    style={[styles.row, isSelected && styles.rowSelected]}
                    onPress={() => {
                      onSelect(item);
                      onClose();
                    }}
                  >
                    <Text style={[styles.rowText, isSelected && styles.rowTextSelected]}>{item}</Text>
                    {isSelected && <Icon name="check" size={16} color={COLORS.primary} />}
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    maxHeight: '70%',
    paddingBottom: 28,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.outlineVariant,
  },
  sheetTitle: { ...FONTS.titleSm, color: COLORS.onSurface },
  list: { paddingHorizontal: 12 },
  stateBox: { paddingVertical: 28, alignItems: 'center', gap: 8 },
  stateText: { ...FONTS.bodyMd, color: COLORS.outline, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
  },
  rowSelected: { backgroundColor: COLORS.primaryContainer },
  rowText: { ...FONTS.bodyLg, color: COLORS.onSurface },
  rowTextSelected: { color: COLORS.primary, fontWeight: '700' },
});