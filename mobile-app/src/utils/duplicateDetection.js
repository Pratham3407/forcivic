// Rule-based duplicate detection for the report flow (pure functions — no React
// Native imports, so they stay unit-testable in plain Node).
//
// Follows AGENTS.md Section 10.4: cluster by location + category + time window
// first, before any AI text/image similarity is layered in later.

import { distanceMeters, getIssueCoords } from '../services/geocode';
import { OPEN_STATUSES } from './issueFilters';

// Two reports within this distance (meters) of each other are candidate dupes.
export const DUP_MAX_DISTANCE_METERS = 150;
// Only issues reported within this many days are considered — an old thread is
// not a "duplicate" of a fresh report.
export const DUP_MAX_AGE_DAYS = 7;

function normalizePoint(coords) {
  if (!coords) return null;
  if (typeof coords.latitude === 'number' && typeof coords.longitude === 'number') {
    return { latitude: coords.latitude, longitude: coords.longitude };
  }
  return null;
}

// Returns candidate duplicate issues sorted by proximity:
//   [{ issue, distanceMeters }]
// Empty array when nothing is close enough, when the input has no coordinates,
// or when the input category doesn't match any nearby open issue.
export function findDuplicateIssues(input, existingIssues, opts = {}) {
  const {
    maxDistanceMeters = DUP_MAX_DISTANCE_METERS,
    maxAgeDays = DUP_MAX_AGE_DAYS,
    now = Date.now(),
  } = opts;

  if (!Array.isArray(existingIssues)) return [];
  if (!input || !input.categoryId) return [];

  const point = normalizePoint(input.coordinates) || normalizePoint(input);
  if (!point) return [];

  const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;

  const matches = existingIssues
    .map((issue) => {
      if (!issue) return null;

      // Same category taxonomy bucket.
      if (issue.categoryId && issue.categoryId !== input.categoryId) return null;

      // Same pincode (when both sides have one).
      if (
        input.pincode &&
        issue.pincode &&
        String(issue.pincode) !== String(input.pincode)
      ) {
        return null;
      }

      // Only merge into threads that are still actionable.
      if (issue.status && !OPEN_STATUSES.includes(issue.status)) return null;

      // Within the proximity window.
      const issuePoint = getIssueCoords(issue);
      if (!issuePoint) return null;
      const dist = distanceMeters(point, issuePoint);
      if (dist > maxDistanceMeters) return null;

      // Within the recency window (only when the issue carries a timestamp).
      const created = issue.createdAt ? new Date(issue.createdAt).getTime() : null;
      if (created && now - created > maxAgeMs) return null;

      return { issue, distanceMeters: Math.round(dist) };
    })
    .filter(Boolean)
    .sort((a, b) => a.distanceMeters - b.distanceMeters);

  return matches;
}
