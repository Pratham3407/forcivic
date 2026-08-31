// Pure feed-ordering & display helpers for the social issue feed (no React
// Native / theme imports — unit-testable in plain Node).

import { distanceMeters, getIssueCoords } from '../services/geocode';

// Feed ordering weights — the default "Nearby + Recent + Relevant" sort.
// Each axis is normalized to 0..1 and combined with these weights (must sum to 1).
// Tunable: raise FEED_WEIGHTS.distance for a stricter "nearest first" feed, or
// FEED_WEIGHTS.priority if severity should dominate. Log any changes in AGENTS.md.
export const FEED_WEIGHTS = {
  distance: 0.4, // proximity to the viewer
  priority: 0.35, // priorityScore (critical issues float)
  recency: 0.25, // how recently it was reported
};

// Reference spans that normalize distance and age to 0..1.
export const FEED_MAX_DISTANCE_KM = 10; // anything ≥10km scores 0 on proximity
export const FEED_MAX_AGE_DAYS = 30; // anything ≥30 days old scores 0 on recency

// "450 m" / "1.2 km" / null when the distance is unknown.
export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return null;
  if (meters < 1) return '0 m';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Resolve an issue/comment timestamp into a Date. Handles:
//   - Date objects (Mongoose lean() yields Date instances for date-typed fields)
//   - ISO 8601 with an explicit zone ("...Z" or "+05:30") → the true instant
//   - Naive ISO strings with no zone ("2026-08-31 09:30 AM", "2026-08-31T09:30:00")
//     → interpreted as UTC (the backend writes UTC so it is never treated as if
//     it were already local), then shown in the device's local timezone.
// Returns null for anything unparseable (legacy locale-format strings), so
// callers can fall back to the raw value instead of inventing a relative label.
export function parseTimestamp(input) {
  if (input instanceof Date) return Number.isFinite(input.getTime()) ? input : null;
  if (typeof input === 'number') return Number.isFinite(input) ? new Date(input) : null;
  if (!input || typeof input !== 'string') return null;
  const s = input.trim();
  // Naive "YYYY-MM-DD hh:mm(:ss) AM/PM" (with space or T) → construct in UTC.
  const naive = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?$/i.exec(s);
  if (naive) {
    let h = Number(naive[4]);
    const meridiem = naive[7] || '';
    if (/PM/i.test(meridiem) && h < 12) h += 12;
    if (/AM/i.test(meridiem) && h === 12) h = 0;
    const d = new Date(Date.UTC(Number(naive[1]), Number(naive[2]) - 1, Number(naive[3]), h, Number(naive[5]), Number(naive[6] || 0)));
    return Number.isFinite(d.getTime()) ? d : null;
  }
  const d = new Date(s);
  return Number.isFinite(d.getTime()) ? d : null;
}

// "12:59 AM" — device-local. Intl-free so it behaves identically in RN Hermes
// and Node tests, and reads fine across the app's Hindi/Gujarati locales too.
function localHourMinute(d) {
  let h = d.getHours();
  const m = d.getMinutes();
  const meridiem = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${meridiem}`;
}

function monthShort(d, t) {
  const months = String(t('feed.months') || '').split('|');
  return months[d.getMonth()] || String(d.getMonth() + 1);
}

// "30 Aug" (localized month abbreviation from feed.months).
function formatDayMonth(d, t) {
  return `${d.getDate()} ${monthShort(d, t)}`;
}

// Start of the local calendar day as epoch ms.
function startOfLocalDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

// Localized issue/comment timestamp, always in the device's local timezone:
//   "Just now"             < 60s elapsed
//   "8 min ago"            < 60m elapsed
//   "2 hr ago"             < 24h elapsed
//   "Yesterday, 12:59 AM"  previous calendar day (once ≥24h elapsed)
//   "30 Aug, 12:59 AM"     1 day ≤ age < 1 year
//   "30 Aug, 2025"         ≥ 1 year
// Elapsed<24h always wins over the calendar label (spec order). Unparseable
// timestamps (legacy locale-format strings) are returned verbatim so "ago" can
// never be appended to an absolute time. `now` is injectable for tests; `t` is
// the i18n translator returned by useI18n().
export function localizedTimeAgo(input, t, now = new Date()) {
  const date = parseTimestamp(input);
  if (!date) return typeof input === 'string' && input ? input : '';
  const diff = Math.max(0, now.getTime() - date.getTime());
  if (diff < 60 * 1000) return t('feed.justNow');
  if (diff < 60 * 60 * 1000) return t('feed.minutesAgo', { n: Math.floor(diff / 60000) });
  if (diff < 24 * 60 * 60 * 1000) return t('feed.hoursAgo', { n: Math.floor(diff / 3600000) });
  const dayDiff = Math.round((startOfLocalDay(now) - startOfLocalDay(date)) / DAY_MS);
  const time = localHourMinute(date);
  if (dayDiff === 1) return t('feed.yesterday', { time });
  if (dayDiff < 365) return t('feed.onDate', { date: formatDayMonth(date, t), time });
  return t('feed.onDateYear', { date: formatDayMonth(date, t), year: String(date.getFullYear()) });
}

function distanceTo(issue, userPoint) {
  const point = getIssueCoords(issue);
  return point ? distanceMeters(userPoint, point) : null;
}

function distanceScore(distMeters) {
  if (!Number.isFinite(distMeters)) return 0;
  const km = Math.min(distMeters / 1000, FEED_MAX_DISTANCE_KM);
  return 1 - km / FEED_MAX_DISTANCE_KM;
}

function priorityScore(p) {
  const s = Number.isFinite(p) ? p : 3.0;
  return Math.max(0, Math.min(1, s / 5));
}

function recencyScore(reportedAt) {
  const ms = new Date(reportedAt).getTime();
  if (!Number.isFinite(ms)) return 0;
  const ageDays = Math.max(0, (Date.now() - ms) / 86400000);
  return Math.max(0, 1 - ageDays / FEED_MAX_AGE_DAYS);
}

function weightedScore(issue, distMeters, hasLocation) {
  if (hasLocation) {
    return (
      FEED_WEIGHTS.distance * distanceScore(distMeters) +
      FEED_WEIGHTS.priority * priorityScore(issue.priorityScore) +
      FEED_WEIGHTS.recency * recencyScore(issue.reportedAt)
    );
  }
  return (
    FEED_WEIGHTS.priority * priorityScore(issue.priorityScore) +
    FEED_WEIGHTS.recency * recencyScore(issue.reportedAt)
  );
}

// Sort the feed by "Nearby + Recent + Relevant" (see FEED_WEIGHTS). Falls back
// to priority/recency ordering when the viewer has no coordinates yet — the
// same behavior the backend already returns. Never mutates the input array.
export function orderFeedIssues(issues, userPoint) {
  if (!Array.isArray(issues)) return [];
  const hasLocation = Boolean(
    userPoint &&
      Number.isFinite(userPoint.latitude) &&
      Number.isFinite(userPoint.longitude)
  );
  const scored = issues
    .filter((issue) => issue && typeof issue === 'object')
    .map((issue) => ({
      issue,
      dist: hasLocation ? distanceTo(issue, userPoint) : null,
      score: 0,
    }));
  scored.forEach((entry) => {
    entry.score = weightedScore(entry.issue, entry.dist, hasLocation);
  });
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    // Stable tie-breaks: newer first, then higher priority, then closer.
    const ageA = new Date(a.issue.reportedAt).getTime() || 0;
    const ageB = new Date(b.issue.reportedAt).getTime() || 0;
    if (ageB !== ageA) return ageB - ageA;
    const pA = Number.isFinite(a.issue.priorityScore) ? a.issue.priorityScore : 0;
    const pB = Number.isFinite(b.issue.priorityScore) ? b.issue.priorityScore : 0;
    if (pB !== pA) return pB - pA;
    return (a.dist ?? Infinity) - (b.dist ?? Infinity);
  });
  return scored.map((entry) => entry.issue);
}

// Distance label ("1.2 km away") for a single issue from the viewer's position.
export function issueDistanceLabel(issue, userPoint) {
  const dist = distanceTo(issue, userPoint);
  const label = formatDistance(dist);
  return label ? `${label} away` : null;
}
