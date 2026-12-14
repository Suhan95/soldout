import mongoose from 'mongoose';

const incrementRuleSchema = new mongoose.Schema(
  {
    upTo: {
      type: Number,
      default: null, // null means "above all previous tiers"
      min: 0,
    },
    increment: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false }
);

const auctionSchema = new mongoose.Schema(
  {
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    date: {
      type: Date,
      required: true,
    },
    logo: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['draft', 'ready', 'live', 'paused', 'completed'],
      default: 'draft',
      index: true,
    },
    purse: {
      type: Number,
      required: true,
      min: 1000,
    },
    minSquad: {
      type: Number,
      required: true,
      min: 1,
      default: 11,
    },
    maxSquad: {
      type: Number,
      required: true,
      min: 1,
      default: 18,
    },
    maxOverseas: {
      type: Number,
      default: null,
      min: 0,
    },
    incrementRules: {
      type: [incrementRuleSchema],
      default: [
        { upTo: 10000, increment: 1000 },
        { upTo: null, increment: 5000 },
      ],
    },
    passKey: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    settings: {
      timerEnabled: { type: Boolean, default: false },
      timerSeconds: { type: Number, default: 30, min: 5, max: 300 },
      showOtherTeamPurses: { type: Boolean, default: true },
      allowSelfRegistration: { type: Boolean, default: true },
      minBasePrice: { type: Number, default: 1000, min: 0 },
      isPublic: { type: Boolean, default: false },
      allowOwnerTeamLogo: { type: Boolean, default: false },
      allowCoOwnerDevice: { type: Boolean, default: false },
      autoApproveOwners: { type: Boolean, default: false },
      allowOwnerJoin: { type: Boolean, default: true },
      showViewerCountPublicly: { type: Boolean, default: false },
      allowReactions: { type: Boolean, default: true },
    },
    announcement: {
      message: { type: String, trim: true, default: '', maxlength: 300 },
      updatedAt: { type: Date, default: null },
    },
    peakViewers: {
      type: Number,
      default: 0,
      min: 0,
    },
    liveState: {
      pickedPlayer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Player',
        default: null,
      },
      currentPlayer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Player',
        default: null,
      },
      currentBid: { type: Number, default: 0 },
      leadingTeam: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Team',
        default: null,
      },
      reauctionRound: { type: Number, default: 0 },
      timerEndsAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

export const Auction = mongoose.model('Auction', auctionSchema);
