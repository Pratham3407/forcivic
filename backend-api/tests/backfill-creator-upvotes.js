// One-off data repair: record the reporter's own upvote on issues created
// BEFORE the creator-upvote fix (upvotes=1 but upvotedBy was empty). Issues
// without a reportedBy.userId (seeded/demo data) are untouched.
//   node tests/backfill-creator-upvotes.js

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const Issue = mongoose.model('Issue', new mongoose.Schema({}, { strict: false }), 'issues');
  const res = await Issue.updateMany(
    {
      upvotes: { $gte: 1 },
      $or: [{ upvotedBy: { $size: 0 } }, { upvotedBy: { $exists: false } }],
      'reportedBy.userId': { $exists: true, $ne: null },
    },
    [{ $set: { upvotedBy: ['$reportedBy.userId'] } }]
  );
  console.log('backfilled issues:', JSON.stringify(res));
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});