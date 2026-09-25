const Setting = require('../models/Setting');
const { getEscalationConfig } = require('../utils/escalation');

// Runtime-editable keys under the `escalation.defaults` Setting doc. The cron
// (slaChecker) and issueController read these first and fall back to
// shared/constants ESCALATION when the doc is absent, so updates here take
// effect on the next escalation pass without a redeploy. Keys not in this list
// are rejected — no orphan knobs can be persisted.
const EDITABLE_KEYS = [
  'ZONE_REOPEN_THRESHOLD',
  'CITY_BREACH_GRACE_HOURS',
  'CITY_INACTION_HOURS',
  'CRITICAL_UNRESOLVED_HOURS',
  'CRITICAL_PRIORITY',
  'DISPLAY_TZ',
];

// Express 4 does not forward rejected promises from async handlers, so errors
// must flow through next(err) for the errorMiddleware (which maps them to the
// standard { error: { code, message, requestId } } shape).
function fail(res, next, status, code, message) {
  res.status(status);
  const err = new Error(message);
  err.code = code;
  return next(err);
}

function validateValue(key, value) {
  if (key === 'DISPLAY_TZ') {
    return typeof value === 'string' && value.length > 0 ? value : null;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  if (key === 'CRITICAL_PRIORITY') return Math.min(Math.max(num, 0), 5);
  if (key === 'ZONE_REOPEN_THRESHOLD') {
    if (num < 1) return null;
    return Math.round(num);
  }
  return num >= 0 ? num : null;
}

async function getSettings(req, res) {
  const value = await getEscalationConfig();
  res.json({ success: true, data: { key: 'escalation.defaults', value } });
}

async function updateSettings(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const incoming = body.value && typeof body.value === 'object' ? body.value : body;

  if (Object.keys(incoming).length === 0) {
    return fail(res, next, 400, 'VALIDATION_ERROR', 'No settings provided to update');
  }

  const validated = {};
  for (const key of Object.keys(incoming)) {
    if (!EDITABLE_KEYS.includes(key)) {
      return fail(res, next, 400, 'VALIDATION_ERROR', `Unknown setting key: ${key}`);
    }
    if (incoming[key] === undefined || incoming[key] === null || incoming[key] === '') {
      continue;
    }
    const value = validateValue(key, incoming[key]);
    if (value === null) {
      return fail(res, next, 400, 'VALIDATION_ERROR', `Invalid value for ${key}`);
    }
    validated[key] = value;
  }

  if (Object.keys(validated).length === 0) {
    return fail(res, next, 400, 'VALIDATION_ERROR', 'No settings provided to update');
  }

  const merged = { ...(await getEscalationConfig()), ...validated };
  await Setting.findOneAndUpdate(
    { key: 'escalation.defaults' },
    {
      key: 'escalation.defaults',
      value: merged,
      description: 'Escalation/SLA defaults (AGENTS.md Section 8). Merged over shared/constants at runtime.',
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const sanitized = {};
  for (const key of EDITABLE_KEYS) sanitized[key] = merged[key];
  res.json({ success: true, data: sanitized });
}

module.exports = { getSettings, updateSettings };