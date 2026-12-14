import mongoose from 'mongoose';

export const PLAYER_ROLES = ['Batsman', 'Bowler', 'All-rounder', 'Wicketkeeper'];
export const PLAYER_STATUSES = ['available', 'live', 'sold', 'unsold', 'retained', 'pending'];

const playerSchema = new mongoose.Schema(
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
      maxlength: 100,
    },
    photo: {
      type: String,
      default: '',
    },
    role: {
      type: String,
      enum: PLAYER_ROLES,
      required: true,
    },
    battingStyle: {
      type: String,
      trim: true,
      default: 'Right-hand bat',
      maxlength: 60,
    },
    bowlingStyle: {
      type: String,
      trim: true,
      default: 'None',
      maxlength: 60,
    },
    age: {
      type: Number,
      min: 10,
      max: 70,
      default: 24,
    },
    category: {
      type: String,
      trim: true,
      default: 'Set A',
      maxlength: 40,
    },
    tags: {
      type: [String],
      default: [],
    },
    isOverseas: {
      type: Boolean,
      default: false,
    },
    basePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: PLAYER_STATUSES,
      default: 'available',
      index: true,
    },
    soldTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    soldPrice: {
      type: Number,
      default: null,
      min: 0,
    },
    selfRegistered: {
      type: Boolean,
      default: false,
    },
    statsNote: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
    },
  },
  { timestamps: true }
);

export const Player = mongoose.model('Player', playerSchema);
