const cron = require('node-cron');
const Issue = require('../models/Issue');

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
        slaBreached: false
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
            note: `SLA deadline (${issue.slaDeadline}) was breached.`
          });

          await issue.save();

          // Emit real-time event to dashboard
          if (io) {
            io.emit('sla_breached', {
              ticketId: issue.ticketId,
              title: issue.title,
              department: issue.department
            });
          }
        }
      } else {
        console.log('[SLA Checker] No new breached issues found.');
      }

    } catch (error) {
      console.error('[SLA Checker] Error running SLA check:', error);
    }
  });
};

module.exports = { startSlaChecker };
