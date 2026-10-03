import React from 'react';
import Badge from './ui/Badge';
import { PRIORITY_VISUALS } from '../theme/priority';
import { getPriorityLevel } from '../utils/issueFilters';
import { useI18n } from '../i18n/LanguageContext';

// Priority tier pill. The tier itself (and its thresholds) comes from
// getPriorityLevel so it can never disagree with the feed/map filters; only
// presentation lives here.
export default function PriorityChip({ score }) {
  const { t } = useI18n();
  const level = getPriorityLevel(score);
  const visuals = PRIORITY_VISUALS[level.key];

  // Not uppercased: the tiers are words ("High"), and the old chip did not
  // shout them either. StatusBadge is the one that wants small caps.
  return <Badge label={t(visuals.labelKey)} tone={visuals.tone} uppercase={false} />;
}