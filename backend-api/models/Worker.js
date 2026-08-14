const mongoose = require('mongoose');

const WorkerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    contact: { type: String, required: true },
    department: { type: String, required: true },
    status: { type: String, enum: ['active', 'on_leave', 'left'], default: 'active' },
    assignedIssues: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Issue' }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Worker', WorkerSchema);
