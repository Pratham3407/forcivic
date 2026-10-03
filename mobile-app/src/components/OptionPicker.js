import React from 'react';
import { Modal, View, Text, Pressable, FlatList, ActivityIndicator } from 'react-native';
import { X, Check } from './icons/lucide';
import { COLORS as colors } from '../constants/colors';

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
      <Pressable className="flex-1 justify-end bg-black/50" onPress={onClose}>
        <Pressable className="max-h-[70%] rounded-t-sheet bg-base-100 pb-7" onPress={(e) => e.stopPropagation()}>
          <View className="flex-row items-center justify-between border-b border-base-300 px-5 py-4">
            <Text className="text-title text-base-content">{title}</Text>
            <Pressable
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="p-1"
            >
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>
          {loading ? (
            <View className="items-center gap-2 py-7">
              <ActivityIndicator size="small" color={colors.primary} />
              <Text className="text-center text-body text-muted">{loadingText}</Text>
            </View>
          ) : (
            <FlatList
              data={options}
              keyExtractor={(item) => item}
              className="px-3"
              ListEmptyComponent={
                emptyText ? (
                  <View className="items-center py-7">
                    <Text className="text-center text-body text-muted">{emptyText}</Text>
                  </View>
                ) : null
              }
              renderItem={({ item }) => {
                const isSelected = item === selected;
                return (
                  <Pressable
                    className={
                      isSelected
                        ? 'flex-row items-center justify-between rounded-field bg-primary-container px-3 py-3.5'
                        : 'flex-row items-center justify-between rounded-field px-3 py-3.5 active:bg-base-200'
                    }
                    onPress={() => {
                      onSelect(item);
                      onClose();
                    }}
                  >
                    <Text
                      className={
                        isSelected
                          ? 'text-body font-semibold text-primary-container-content'
                          : 'text-body text-base-content'
                      }
                    >
                      {item}
                    </Text>
                    {isSelected && <Check size={18} color={colors['primary-container-content']} />}
                  </Pressable>
                );
              }}
            />
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}