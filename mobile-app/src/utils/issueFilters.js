// Pure issue-filtering helpers (no React Native / theme imports — unit-testable
// in plain Node). Single source of truth for how the issue list and the map
// filter the SAME dataset: both screens consume filterIssues() output, never
// their own ad-hoc filtering.

import { getIssueCoords } from '../services/geocode';

// Statuses considered "open" (i.e. not yet resolved/verified). Mirrors the
// status lifecycle in /shared/constants.js.
export const OPEN_STATUSES = ['Reported', 'Acknowledged', 'Assigned', 'In Progress'];

// Default filter state (matches "show everything" — Test 1 requires all issues
// on the map by default).
export const DEFAULT_ISSUE_FILTERS = { status: 'all', priority: 'all', category: 'all' };

// Priority tiers — thresholds MUST stay in sync with PriorityChip/PRIORITY_VISUALS:
// >=4.5 critical, >=3.5 high, >=2.5 medium, else low. Missing/invalid scores
// fall back to the backend default of 3.0 (medium) instead of crashing.
export function getPriorityLevel(score) {
  const s = Number.isFinite(score) ? score : 3.0;
  if (s >= 4.5) return { key: 'critical', tier: 0 };
  if (s >= 3.5) return { key: 'high', tier: 1 };
  if (s >= 2.5) return { key: 'medium', tier: 2 };
  return { key: 'low', tier: 3 };
}

function matchesStatus(issueStatus, filterStatus) {
  if (!filterStatus || filterStatus === 'all') return true;
  const s = String(issueStatus || '');
  if (filterStatus === 'open') return OPEN_STATUSES.includes(s);
  return s === filterStatus;
}

function matchesPriority(priorityScore, filterPriority) {
  if (!filterPriority || filterPriority === 'all') return true;
  const s = Number.isFinite(priorityScore) ? priorityScore : 3.0;
  if (filterPriority === 'high') return s >= 3.5; // critical folds into high
  if (filterPriority === 'medium') return s >= 2.5 && s < 3.5;
  if (filterPriority === 'low') return s < 2.5;
  return true;
}

function matchesCategory(issue, filterCategory) {
  if (!filterCategory || filterCategory === 'all') return true;
  const target = String(filterCategory).toLowerCase();
  const byId = String(issue.categoryId || '').toLowerCase();
  const byName = String(issue.category || '').toLowerCase();
  return byId === target || byName === target;
}

// AND semantics: every active filter must match. Defensive against malformed
// issues — a null/non-object entry is dropped rather than thrown on.
export function filterIssues(issues, filters = {}) {
  if (!Array.isArray(issues)) return [];
  const { status = 'all', priority = 'all', category = 'all' } = filters || {};
  return issues.filter((issue) => {
    if (!issue || typeof issue !== 'object') return false;
    return (
      matchesStatus(issue.status, status) &&
      matchesPriority(issue.priorityScore, priority) &&
      matchesCategory(issue, category)
    );
  });
}

// Stable unique marker key. Never array indexes — so React correctly removes
// markers that leave the filtered set instead of reusing them.
export function getIssueId(issue) {
  if (!issue || typeof issue !== 'object') return null;
  const candidate = issue._id || issue.id || issue.ticketId;
  return candidate && String(candidate) !== 'undefined' ? String(candidate) : null;
}

// Unique categories present in the issue dataset, for the category filter chips.
export function getCategoryOptions(issues, selected = 'all') {
  if (!Array.isArray(issues)) return [{ value: 'all', label: 'All' }];
  const seen = new Map();
  issues.forEach((issue) => {
    if (!issue || typeof issue !== 'object') return;
    const id = issue.categoryId || issue.category;
    const label = issue.category || issue.categoryId;
    if (id && label) seen.set(String(id), String(label));
  });
  const options = Array.from(seen.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
  if (selected !== 'all' && !seen.has(String(selected)) && selected) {
    options.unshift({ value: String(selected), label: String(selected) });
  }
  options.unshift({ value: 'all', label: 'All' });
  return options;
}

// True only when an issue carries usable coordinates (shared by native markers
// and the web canvas so the two can never disagree about what is placeable).
export function hasValidCoordinates(issue) {
  return getIssueCoords(issue) !== null;
}
