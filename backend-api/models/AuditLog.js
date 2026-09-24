const mongoose = require('mongoose');

// Append-only governance audit trail for the RBAC overhaul. Every privileged
// mutation (admin/worker CRUD, scope assignments, escalation state changes)
// writes a row here so scope decisions are explainable to judges.
const AuditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId }, // Admin/Worker/User _id
    actorRole: { type: String, required: true }, // super_admin | city_admin | district_admin | worker | civilian | system
    action: { type: String, required: true }, // e.g. 'admin.created', 'scope.changed', 'issue.escalated'
    entityType: { type: String, required: true }, // 'Admin' | 'Worker' | 'Issue' | 'Zone' | 'City' | 'State' | 'Setting'
    entityId: { type: mongoose.Schema.Types.ObjectId },
    before: { type: mongoose.Schema.Types.Mixed },
    after: { type: mongoose.Schema.Types.Mixed },
    note: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: true }
);

AuditLogSchema.index({ entityType: 1, entityId: 1 });
AuditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AuditLog', AuditLogSchema);