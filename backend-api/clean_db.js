// Development-only issue reset.
//
// Dry-run by default:
//   node clean_db.js
//
// After reviewing the printed counts, an owner may approve the reset by
// setting FORLOK_RESET_ISSUES=1 and rerunning against a local development URI.
// This script never deletes users, admins, contractors, auth data, settings,
// cities, zones, or wards.
const mongoose = require('mongoose');

const mongoURI = String(
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/forcivic',
).trim();
const approved = process.env.FORLOK_RESET_ISSUES === '1';

function assertDevelopmentDatabase(uri) {
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error('MONGODB_URI is malformed; refusing to inspect or reset data.');
  }

  const localHost = ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
  const database = parsed.pathname.replace(/^\//, '').toLowerCase();
  const developmentName = /(^|[-_])(dev|development|test|local)([-_]|$)/.test(database)
    || database === 'forcivic';
  if (!localHost || !developmentName) {
    throw new Error(
      'Refusing to run against a non-local or non-development database. ' +
      'Use a local development MONGODB_URI.',
    );
  }
}

async function resetIssues() {
  assertDevelopmentDatabase(mongoURI);
  await mongoose.connect(mongoURI);

  const db = mongoose.connection;
  const issueIds = await db.collection('issues').distinct('_id');
  const linked = issueIds.length
    ? {
        comments: await db.collection('comments').countDocuments({ issueId: { $in: issueIds } }),
        flags: await db.collection('flags').countDocuments({ issueId: { $in: issueIds } }),
        notifications: await db.collection('notifications').countDocuments({ issueId: { $in: issueIds } }),
        auditLogs: await db.collection('auditlogs').countDocuments({
          entityType: 'Issue',
          entityId: { $in: issueIds },
        }),
      }
    : { comments: 0, flags: 0, notifications: 0, auditLogs: 0 };

  console.log(JSON.stringify({
    database: mongoURI.replace(/\/\/[^@]+@/, '//***@'),
    collections: {
      issues: issueIds.length,
      ...linked,
    },
    preserved: ['users', 'admins', 'settings', 'cities', 'zones', 'wards'],
    approved,
  }, null, 2));

  if (!approved) {
    console.log('Dry run only. Set FORLOK_RESET_ISSUES=1 after owner approval to delete this exact scope.');
    return;
  }

  if (issueIds.length) {
    await Promise.all([
      db.collection('comments').deleteMany({ issueId: { $in: issueIds } }),
      db.collection('flags').deleteMany({ issueId: { $in: issueIds } }),
      db.collection('notifications').deleteMany({ issueId: { $in: issueIds } }),
      db.collection('auditlogs').deleteMany({
        entityType: 'Issue',
        entityId: { $in: issueIds },
      }),
      db.collection('issues').deleteMany({ _id: { $in: issueIds } }),
    ]);
  }
  console.log('Issue reset complete. No account or configuration collections were modified.');
}

resetIssues()
  .catch((error) => {
    console.error(`Issue reset refused or failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
