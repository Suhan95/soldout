import mongoose from 'mongoose';

export const JOIN_STATUSES = ['not_joined', 'pending', 'approved', 'rejected', 'removed'];

const teamSchema = new mongoose.Schema(
  {
    auction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    shortName: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 6,
      default: '',
    },
    logo: {
      type: String,
      default: '',
    },
    color: {
      type: String,
      default: '#F5B301',
      trim: true,
    },
    passKey: {
      type: String,
      default: null,
      uppercase: true,
      trim: true,
    },
    keyRevoked: {
      type: Boolean,
      default: false,
    },
    revokedKeys: {
      type: [String],
      default: [],
    },
    purseRemaining: {
      type: Number,
      required: true,
      min: 0,
    },
    players: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Player',
      },
    ],
    claimed: {
      type: Boolean,
      default: false,
    },
    ownerName: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },
    captainName: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },
    ownerPhoto: {
      type: String,
      default: '',
    },
    captainPhoto: {
      type: String,
      default: '',
    },
    ownerPhone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 30,
    },
    joinStatus: {
      type: String,
      enum: JOIN_STATUSES,
      default: 'not_joined',
      index: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 240,
    },
    ownerTokenVersion: {
      type: Number,
      default: 1,
    },
  },
  { timestamps: true }
);

teamSchema.index({ auction: 1, name: 1 }, { unique: true });
teamSchema.index(
  { passKey: 1 },
  {
    unique: true,
    partialFilterExpression: { passKey: { $type: 'string' } },
  }
);

export const Team = mongoose.model('Team', teamSchema);
