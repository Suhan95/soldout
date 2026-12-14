import mongoose from 'mongoose';

const bidSchema = new mongoose.Schema(
  {
    auction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      required: true,
      index: true,
    },
    player: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      required: true,
      index: true,
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    round: {
      type: Number,
      default: 0,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    round: {
      type: Number,
      default: 0,
    },
    undone: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

bidSchema.index({ auction: 1, player: 1, timestamp: -1 });

export const Bid = mongoose.model('Bid', bidSchema);
