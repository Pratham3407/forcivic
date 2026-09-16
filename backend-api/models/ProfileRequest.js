const mongoose = require('mongoose');

const ProfileRequestSchema = new mongoose.Schema(
  {
    requesterId: { 
      type: mongoose.Schema.Types.ObjectId, 
      required: true,
      refPath: 'requesterModel'
    },
    requesterModel: {
      type: String,
      required: true,
      enum: ['Admin', 'Worker']
    },
    requestedChanges: {
      type: Object, // Stores key-value pairs of the fields they want to change
      required: true
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin'
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('ProfileRequest', ProfileRequestSchema);
