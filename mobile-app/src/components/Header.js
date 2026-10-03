import React from 'react';
import { View, Text } from 'react-native';
import Icon from './Icon';
import IconButton from './ui/IconButton';
import { Bell } from './icons/lucide';
import { useI18n } from '../i18n/LanguageContext';
import { useThemeColors } from '../theme/ThemeProvider';

// Global top bar. The bell opens the notifications screen; identity is the
// authenticated citizen, never a hardcoded role pill.
export default function Header({ pincode = '', userName = '', onOpenNotifications = null }) {
  const { t } = useI18n();
  const colors = useThemeColors();

  return (
    <View className="h-14 flex-row items-center gap-2 border-b border-base-300 bg-base-100 px-3">
      <Icon name="location_on" size={20} color={colors.primary} />
      <Text className="text-title text-primary">ForLok</Text>
      {pincode ? <Text className="text-label text-muted">• {pincode}</Text> : null}
      {userName ? (
        <Text className="ml-auto shrink text-label text-muted" numberOfLines={1}>
          {userName}
        </Text>
      ) : null}
      <IconButton
        icon={Bell}
        // The bell was an icon-only TouchableOpacity with no label at all, so a
        // screen reader announced it as an unlabelled button. IconButton makes
        // the label a required prop, so this can no longer regress.
        accessibilityLabel={t('notifications.title')}
        onPress={onOpenNotifications}
        variant="filled"
        shape="circle"
        size={20}
      />
    </View>
  );
}