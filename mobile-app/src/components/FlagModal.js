import React, { useEffect, useState } from 'react';
import { View, Text, Modal, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/colors';
import Icon from './Icon';
import { FLAG_REASONS } from '../shared/constants';
import { useI18n } from '../i18n/LanguageContext';

// Reason key → i18n key (the canonical enum lives in /shared + backend).
const REASON_I18N = {
  spam_duplicate: 'detail.reasonSpam',
  offensive: 'detail.reasonOffensive',
  wrong_location: 'detail.reasonWrongLocation',
  fake_report: 'detail.reasonFake',
  other: 'detail.reasonOther',
};

// Modal for flagging an issue. Keys mirror FLAG_REASONS in
// backend-api/controllers/flagController.js — unknown keys get a 400 from the API.
export default function FlagModal({ visible, issueTitle, onClose, onSubmit, submitting = false }) {
  const { t } = useI18n();
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');

  // Reset the form every time the modal opens so a stale selection never
  // leaks into the next flag.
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
        style={styles.overlay}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, SHADOWS.elevated]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>{t('detail.flagThisIssue')}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <Icon name="close" size={20} color={COLORS.onSurfaceVariant} />
            </TouchableOpacity>
          </View>
          <Text style={styles.subtitle} numberOfLines={2}>
            {issueTitle || ''}
          </Text>

          <View style={styles.reasonList}>
            {FLAG_REASONS.map((r) => {
              const active = reason === r.key;
              return (
                <TouchableOpacity
                  key={r.key}
                  style={[styles.reasonRow, active && styles.reasonRowActive]}
                  onPress={() => setReason(r.key)}
                  activeOpacity={0.7}
                >
                  <Icon name={r.icon} size={18} color={active ? COLORS.primary : COLORS.onSurfaceVariant} />
                  <Text style={[styles.reasonLabel, active && { color: COLORS.primary, fontWeight: '700' }]}>
                    {t(REASON_I18N[r.key] || 'detail.reasonOther')}
                  </Text>
                  <View style={[styles.radio, active && styles.radioActive]}>
                    {active && <View style={styles.radioDot} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <TextInput
            style={styles.noteInput}
            placeholder={t('detail.flagNotePlaceholder')}
            placeholderTextColor={COLORS.outline}
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={500}
          />

          <TouchableOpacity
            style={[styles.submitBtn, (!reason || submitting) && { opacity: 0.5 }]}
            onPress={handleSubmit}
            disabled={!reason || submitting}
            activeOpacity={0.85}
          >
            <Icon name="flag" size={18} color={COLORS.onPrimary} />
            <Text style={styles.submitText}>{submitting ? t('detail.flagSubmit') : t('detail.flagSubmit')}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: COLORS.overlay },
  sheet: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 32,
    maxHeight: '82%',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.outlineVariant, marginBottom: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...FONTS.headlineMdMobile, color: COLORS.onSurface },
  subtitle: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 6, marginBottom: 14 },
  reasonList: { gap: 8 },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    backgroundColor: COLORS.surfaceContainerLowest,
  },
  reasonRowActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryFixed + '40' },
  reasonLabel: { ...FONTS.bodyMd, color: COLORS.onSurface, flex: 1 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: COLORS.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.primary },
  noteInput: {
    ...FONTS.bodyMd,
    color: COLORS.onSurface,
    backgroundColor: COLORS.surfaceContainerLow,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    padding: 12,
    minHeight: 56,
    marginTop: 12,
    textAlignVertical: 'top',
  },
  submitBtn: {
    height: 50,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  submitText: { ...FONTS.labelLg, color: COLORS.onPrimary, fontWeight: '700' },
});
