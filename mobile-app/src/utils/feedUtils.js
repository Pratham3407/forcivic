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

// Relative timestamp: "just now", "12m", "3h", "2d", or the raw string when the
// date can't be parsed (mock data uses locale strings — keep them as-is).
export function formatTimeAgo(input) {
  if (!input) return null;
  const ms = new Date(input).getTime();
  if (!Number.isFinite(ms)) return String(input);
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return new Date(ms).toLocaleDateString();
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
