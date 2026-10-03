import React, { useEffect, useState } from 'react';
import { View, Text, Modal, Pressable, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { X, Flag, Check } from './icons/lucide';
import Icon from './Icon';
import { FLAG_REASONS } from '../shared/constants';
import { useI18n } from '../i18n/LanguageContext';
import { COLORS as colors } from '../constants/colors';

const REASON_I18N = {
  spam_duplicate: 'detail.reasonSpam',
  offensive: 'detail.reasonOffensive',
  wrong_location: 'detail.reasonWrongLocation',
  fake_report: 'detail.reasonFake',
  other: 'detail.reasonOther',
};

export default function FlagModal({ visible, issueTitle, onClose, onSubmit, submitting = false }) {
  const { t } = useI18n();
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (visible) {
      setReason(null);
      setNote('');
    }
  }, [visible]);

  const handleSubmit = () => {
    if (!reason || submitting) return;
    onSubmit(reason, note.trim());
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end"
      >
        <Pressable className="absolute inset-0 bg-black/50" onPress={onClose} />
        <View className="max-h-[85%] rounded-t-sheet bg-base-100 p-5 pb-8">
          <View className="mb-3 h-1 w-10 self-center rounded-full bg-base-300" />
          <View className="flex-row items-center justify-between">
            <Text className="text-title text-base-content">{t('detail.flagThisIssue')}</Text>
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
          <Text className="mb-3.5 mt-1.5 text-body-sm text-muted" numberOfLines={2}>
            {issueTitle || ''}
          </Text>

          <View className="gap-2">
            {FLAG_REASONS.map((r) => {
              const active = reason === r.key;
              return (
                <Pressable
                  key={r.key}
                  className={
                    active
                      ? 'flex-row items-center gap-2.5 rounded-field border border-primary bg-primary-container px-3 py-3'
                      : 'flex-row items-center gap-2.5 rounded-field border border-base-300 bg-base-100 px-3 py-3 active:bg-base-200'
                  }
                  onPress={() => setReason(r.key)}
                >
                  <Icon
                    name={r.icon}
                    size={18}
                    color={active ? colors.primary : colors.muted}
                  />
                  <Text
                    className={
                      active
                        ? 'flex-1 text-body font-bold text-primary-container-content'
                        : 'flex-1 text-body text-base-content'
                    }
                  >
                    {t(REASON_I18N[r.key] || 'detail.reasonOther')}
                  </Text>
                  <View
                    className={
                      active
                        ? 'h-5 w-5 items-center justify-center rounded-full border-2 border-primary'
                        : 'h-5 w-5 items-center justify-center rounded-full border-2 border-base-300'
                    }
                  >
                    {active && <View className="h-2.5 w-2.5 rounded-full bg-primary" />}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            className="mt-3 min-h-[56px] rounded-field border border-base-300 bg-base-200 p-3 text-body text-base-content"
            placeholder={t('detail.flagNotePlaceholder')}
            placeholderTextColor={colors.muted}
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={500}
            textAlignVertical="top"
          />

          <Pressable
            className={
              !reason || submitting
                ? 'mt-4 h-12 flex-row items-center justify-center gap-2 rounded-field bg-primary opacity-50'
                : 'mt-4 h-12 flex-row items-center justify-center gap-2 rounded-field bg-primary active:opacity-90'
            }
            onPress={handleSubmit}
            disabled={!reason || submitting}
            accessibilityRole="button"
            accessibilityLabel={t('detail.flagSubmit')}
          >
            <Flag size={18} color={colors['primary-content']} />
            <Text className="text-label font-bold text-primary-content">
              {t('detail.flagSubmit')}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
