import mongoose from 'mongoose';

const joinRequestSchema = new mongoose.Schema(
  {
    auction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      required: true,
      index: true,
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
      index: true,
    },
    requestId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    ownerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    captainName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    ownerPhone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 30,
    },
    ownerPhoto: {
      type: String,
      default: '',
    },
    captainPhoto: {
      type: String,
      default: '',
    },
    teamLogo: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'removed'],
      default: 'pending',
      index: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 240,
    },
    tokenVersion: {
      type: Number,
      default: 1,
    },
  },
  { timestamps: true }
);

joinRequestSchema.index({ auction: 1, status: 1, createdAt: -1 });

export const JoinRequest = mongoose.model('JoinRequest', joinRequestSchema);
