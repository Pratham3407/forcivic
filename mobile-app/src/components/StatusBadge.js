import React from 'react';
import Badge from './ui/Badge';
import { useI18n } from '../i18n/LanguageContext';

// Issue lifecycle → semantic tone.
//
// Tones are re-derived rather than copied from the old literal palette, because
// the legacy colours were grouped by accident: Acknowledged/Assigned shared one
// grey, and In Progress/Resolved/Verified all shared the old `secondary`, which
// in this palette is itself a green -- so "In Progress" rendered green and read
// as finished. Now:
//
//   Reported            primary  teal,   just filed
//   Acknowledged        neutral  grey,   seen but nothing happening yet
//   Assigned/In Progress info    blue,   a human is on it
//   Resolved/Verified   success  green,  done
//   Flagged             error    red,    withheld pending moderation
//
// Keys are the existing detail.status* set, so no new strings.
const STATUS_VISUALS = {
  Reported: { tone: 'primary', key: 'detail.statusReported' },
  Acknowledged: { tone: 'neutral', key: 'detail.statusAcknowledged' },
  Assigned: { tone: 'info', key: 'detail.statusAssigned' },
  'In Progress': { tone: 'info', key: 'detail.statusInProgress' },
  Resolved: { tone: 'success', key: 'detail.statusResolved' },
  'Verified/Closed': { tone: 'success', key: 'detail.statusVerified' },
  Flagged: { tone: 'error', key: 'detail.statusFlagged' },
};

const FALLBACK = STATUS_VISUALS.Reported;

export default function StatusBadge({ status }) {
  const { t } = useI18n();
  const visual = STATUS_VISUALS[status] || FALLBACK;
  return <Badge label={t(visual.key)} tone={visual.tone} />;
}