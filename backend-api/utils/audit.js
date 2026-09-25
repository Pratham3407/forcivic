const AuditLog = require('../models/AuditLog');

// Best-effort governance logging. Never throws: an audit write failure must
// never fail the primary mutation it describes. `context` is the express
// request (for identity + ip derivation) plus any overrides.
async function logAudit({ req, actor, actorRole, action, entityType, entityId, before, after, note = '' }) {
  const actorId = actor || (req && req.user && req.user.id) || null;
  const role = actorRole || (req && req.user && req.user.role) || 'system';
  const ip =
    (req && req.headers && (req.headers['x-forwarded-for'] || '').split(',')[0].trim()) ||
    (req && req.socket && req.socket.remoteAddress) ||
    '';
  try {
    await AuditLog.create({
      actor: actorId || undefined,
      actorRole: role,
      action,
      entityType,
      entityId: entityId || undefined,
      before: before === undefined ? undefined : before,
      after: after === undefined ? undefined : after,
      note,
      ip,
    });
  } catch (err) {
    console.error(`[AuditLog] ${action} write failed:`, err.message);
  }
}

module.exports = { logAudit };