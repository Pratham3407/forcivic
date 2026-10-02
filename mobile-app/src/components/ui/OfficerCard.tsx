import React from "react";
import { Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { cx } from "../../utils/cx";
import { useThemeColors } from "../../theme/ThemeProvider";

/** Mirrors `Issue.assignedWorker` / `Issue.officerInCharge` on the server. */
export type Officer = {
  name?: string | null;
  contact?: string | null;
} | null;

export type OfficerCardProps = {
  officer: Officer;
  /** Caption above the name, normally `t('detail.officerDeployed')`. */
  label: string;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Inline display of the officer assigned to an issue.
 *
 * Deliberately read-only: there is no worker profile screen and tapping this
 * must not navigate anywhere. It reproduces the avatar-initial row that
 * IssueDetailScreen renders today, plus the optional contact number, and
 * returns null when nothing is assigned so callers do not need a guard.
 */
export default function OfficerCard({
  officer,
  label,
  testID,
  className,
  style,
}: OfficerCardProps) {
  const colors = useThemeColors();
  const name = officer?.name?.trim();

  if (!name) return null;

  const initial = name.charAt(0).toUpperCase();

  return (
    <View
      testID={testID}
      className={cx(
        "flex-row items-center gap-3 rounded-box border border-base-300 bg-base-100 p-3",
        className,
      )}
      style={style}
    >
      <View
        className="h-9 w-9 items-center justify-center rounded-full bg-primary"
      >
        <Text className="text-body-medium text-primary-content">{initial}</Text>
      </View>

      <View className="flex-1">
        <Text className="text-label text-muted">{label}</Text>
        <Text numberOfLines={1} className="text-body-medium text-base-content">
          {name}
        </Text>
        {officer?.contact ? (
          <Text
            accessibilityRole="text"
            className="text-body-sm text-muted"
            selectable
          >
            {officer.contact}
          </Text>
        ) : null}
      </View>
    </View>
  );
}