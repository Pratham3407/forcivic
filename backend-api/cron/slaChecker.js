const cron = require('node-cron');
const Issue = require('../models/Issue');
const { decideEscalation, getEscalationConfig, OPEN_STATUSES } = require('../utils/escalation');
const { logAudit } = require('../utils/audit');
const { emitIssueEvent } = require('../utils/socketRooms');
const { SOCKET_EVENTS } = require('../../shared/constants');

// Apply the escalation decision to an issue (timeline + auditTrail + event out).
async function applyEscalation(issue, decision, io) {
  if (!decision) return false;
  if (issue.escalationLevel >= decision.level && issue.escalatedTo === decision.escalateTo) return false;

  const prevTier = issue.escalationLevel || 0;
  issue.escalatedTo = decision.escalateTo;
  issue.escalatedAt = new Date();
  issue.escalationLevel = decision.level;

  issue.timeline.push({
    status: issue.status,
    time: new Date().toLocaleString(),
    note: `Escalated to ${
      decision.escalateTo === 'super_admin' ? 'the state admin (Super Admin)' : 'the City Admin'
    } (${decision.reason}).`,
  });

  issue.auditTrail.push({
    action: 'escalated',
    actor: 'system',
    actorRole: 'system',
    timestamp: new Date(),
    note: `Auto-escalated from tier ${prevTier} to tier ${decision.level} (${decision.reason}).`,
    oldValue: prevTier,
    newValue: decision.level,
  });

  await issue.save();

  await logAudit({
    actorRole: 'system',
    action: 'issue.escalated',
    entityType: 'Issue',
    entityId: issue._id,
    before: { escalationLevel: prevTier, escalatedTo: null },
    after: { escalationLevel: decision.level, escalatedTo: decision.escalateTo },
    note: `Auto-escalated ${decision.reason} to tier ${decision.level} (${decision.escalateTo}).`,
  });

  if (io) {
    emitIssueEvent(io, SOCKET_EVENTS.ISSUE_ESCALATED, {
      ticketId: issue.ticketId,
      title: issue.title,
      escalatedTo: decision.escalateTo,
      reason: decision.reason,
    }, issue);
  }
  return true;
}

const startSlaChecker = (io) => {
  // Run every hour
  cron.schedule('0 * * * *', async () => {
    console.log('[SLA Checker] Running scheduled check...');
    try {
      const now = new Date();

      // Find issues that are not resolved/closed, have a deadline, and are past the deadline
      const breachedIssues = await Issue.find({
        status: { $nin: ['Resolved', 'Verified/Closed'] },
        slaDeadline: { $lt: now },
        slaBreached: false,
      });

      if (breachedIssues.length > 0) {
        console.log(`[SLA Checker] Found ${breachedIssues.length} newly breached issues. Updating...`);

        for (const issue of breachedIssues) {
          issue.slaBreached = true;
          issue.priorityScore = Math.min(issue.priorityScore + 1.0, 5.0); // Increase priority

          issue.auditTrail.push({
            action: 'sla_breach',
            actor: 'system',
            actorRole: 'system',
            note: `SLA deadline (${issue.slaDeadline}) was breached.`,
          });

          await issue.save();

          await logAudit({
            actorRole: 'system',
            action: 'issue.sla_breached',
            entityType: 'Issue',
            entityId: issue._id,
            before: { slaBreached: false, priorityScore: issue.priorityScore - 1.0 },
            after: { slaBreached: true, priorityScore: issue.priorityScore },
            note: `SLA deadline (${issue.slaDeadline}) breached; priority raised.`,
          });

          // Emit real-time event to the issue's scope-admins + reporter
          if (io) {
            emitIssueEvent(io, SOCKET_EVENTS.SLA_BREACHED, {
              ticketId: issue.ticketId,
              title: issue.title,
              department: issue.department,
            }, issue);
          }
        }
      } else {
        console.log('[SLA Checker] No new breached issues found.');
      }

      // Escalation pass (Phase 2): every open issue is evaluated against the
      // configured escalation rules — zone SLA breach / reopen storm → City
      // Admin; city-level inaction / critical timeout → Super Admin.
      const openIssues = await Issue.find({ status: { $in: OPEN_STATUSES } });
      const cfg = await getEscalationConfig();
      let escalatedCount = 0;
      for (const issue of openIssues) {
        const decision = decideEscalation(issue, cfg);
        if (await applyEscalation(issue, decision, io)) escalatedCount += 1;
      }
      console.log(`[SLA Checker] Escalation pass done (${escalatedCount} escalated).`);
    } catch (error) {
      console.error('[SLA Checker] Error running SLA check:', error);
    }
  });
};

module.exports = { startSlaChecker, applyEscalation };