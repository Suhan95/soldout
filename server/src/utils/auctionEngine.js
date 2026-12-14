import { Auction } from '../models/Auction.js';
import { Team } from '../models/Team.js';
import { Player } from '../models/Player.js';
import { Bid } from '../models/Bid.js';
import { buildPresenceSnapshot } from './presenceTracker.js';

// Per-auction sequential lock to prevent concurrent race conditions on bids / sold
const auctionLocks = new Map();

export async function withAuctionLock(auctionId, task) {
  const key = String(auctionId);
  const previous = auctionLocks.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  auctionLocks.set(key, current);

  try {
    await previous;
    return await task();
  } finally {
    release();
    if (auctionLocks.get(key) === current) {
      auctionLocks.delete(key);
    }
  }
}

export function getNextIncrement(currentBid, incrementRules = []) {
  const sortedFinite = incrementRules
    .filter((r) => r.upTo !== null && r.upTo !== undefined)
    .sort((a, b) => a.upTo - b.upTo);
  const catchAll = incrementRules.find((r) => r.upTo === null || r.upTo === undefined);

  for (const rule of sortedFinite) {
    if (currentBid < rule.upTo) {
      return rule.increment;
    }
  }
  if (catchAll) return catchAll.increment;
  if (sortedFinite.length > 0) return sortedFinite[sortedFinite.length - 1].increment;
  return 1000;
}

export function computeNextBidAmount(auction, player) {
  if (!player) return 0;
  if (!auction.liveState?.leadingTeam) {
    return player.basePrice;
  }
  const current = auction.liveState.currentBid || player.basePrice;
  return current + getNextIncrement(current, auction.incrementRules);
}

export function computeTeamEligibility(team, auction, player, bidAmount) {
  const squadPlayers = Array.isArray(team.players) ? team.players : [];
  const squadCount = squadPlayers.length;
  const slotsLeft = Math.max(0, auction.maxSquad - squadCount);
  const slotsStillNeededAfterThis = Math.max(0, auction.minSquad - (squadCount + 1));
  const minBase = auction.settings?.minBasePrice || 0;
  const reserveRequired = slotsStillNeededAfterThis * minBase;
  const maxAffordableBid = Math.max(0, team.purseRemaining - reserveRequired);

  const overseasCount = squadPlayers.filter((p) => p && p.isOverseas).length;

  let eligible = true;
  let reason = '';

  if (auction.liveState?.leadingTeam && String(auction.liveState.leadingTeam) === String(team._id)) {
    eligible = false;
    reason = 'Already leading the bid';
  } else if (squadCount >= auction.maxSquad) {
    eligible = false;
    reason = `Squad full (${squadCount}/${auction.maxSquad})`;
  } else if (
    player?.isOverseas &&
    auction.maxOverseas !== null &&
    auction.maxOverseas !== undefined &&
    overseasCount >= auction.maxOverseas
  ) {
    eligible = false;
    reason = `Overseas/Guest limit reached (${auction.maxOverseas})`;
  } else if (team.purseRemaining < bidAmount) {
    eligible = false;
    reason = `Insufficient purse (${team.purseRemaining.toLocaleString('en-IN')} left)`;
  } else if (bidAmount > maxAffordableBid) {
    eligible = false;
    reason = `Must reserve ${reserveRequired.toLocaleString('en-IN')} for ${slotsStillNeededAfterThis} min squad slot${slotsStillNeededAfterThis > 1 ? 's' : ''}`;
  }

  return {
    eligible,
    reason,
    squadCount,
    slotsLeft,
    overseasCount,
    reserveRequired,
    maxAffordableBid,
  };
}

export async function buildLiveStateSnapshot(
  auctionId,
  { viewerTeamId = null, maskOtherPurses = false, includeOrganizerFields = false } = {}
) {
  const auction = await Auction.findById(auctionId).lean();
  if (!auction) return null;

  const [teamsRaw, playersRaw] = await Promise.all([
    Team.find({ auction: auction._id })
      .populate('players', 'name role photo basePrice soldPrice status isOverseas category battingStyle bowlingStyle age')
      .sort({ createdAt: 1 })
      .lean(),
    Player.find({ auction: auction._id })
      .populate('soldTo', 'name shortName color ownerName captainName')
      .sort({ createdAt: 1 })
      .lean(),
  ]);

  const currentPlayerId = auction.liveState?.currentPlayer ? String(auction.liveState.currentPlayer) : null;
  const pickedPlayerId = auction.liveState?.pickedPlayer ? String(auction.liveState.pickedPlayer) : null;

  const currentPlayer = currentPlayerId
    ? playersRaw.find((p) => String(p._id) === currentPlayerId) || null
    : null;
  const pickedPlayer = pickedPlayerId
    ? playersRaw.find((p) => String(p._id) === pickedPlayerId) || null
    : null;

  const leadingTeamId = auction.liveState?.leadingTeam ? String(auction.liveState.leadingTeam) : null;
  const leadingTeamRaw = leadingTeamId
    ? teamsRaw.find((t) => String(t._id) === leadingTeamId) || null
    : null;

  const nextBidAmount = currentPlayer ? computeNextBidAmount(auction, currentPlayer) : 0;
  const currentIncrement = currentPlayer
    ? auction.liveState?.leadingTeam
      ? getNextIncrement(auction.liveState.currentBid, auction.incrementRules)
      : 0
    : 0;

  let bids = [];
  if (currentPlayer) {
    bids = await Bid.find({
      auction: auction._id,
      player: currentPlayer._id,
      round: auction.liveState?.reauctionRound || 0,
      undone: false,
    })
      .populate('team', 'name shortName color logo')
      .sort({ timestamp: -1, _id: -1 })
      .lean();
  }

  const shouldHideOtherPurses =
    maskOtherPurses && auction.settings?.showOtherTeamPurses === false;

  const teams = teamsRaw.map((team) => {
    const eligibility = computeTeamEligibility(team, auction, currentPlayer, nextBidAmount);
    const isViewerTeam = viewerTeamId && String(team._id) === String(viewerTeamId);
    const hidePurse = shouldHideOtherPurses && !isViewerTeam;

    const roleBalance = {
      Batsman: 0,
      Bowler: 0,
      'All-rounder': 0,
      Wicketkeeper: 0,
    };
    for (const p of team.players || []) {
      if (p?.role && roleBalance[p.role] !== undefined) {
        roleBalance[p.role] += 1;
      }
    }

    const sortedPlayers = [...(team.players || [])].sort(
      (a, b) => (b?.soldPrice || 0) - (a?.soldPrice || 0)
    );
    const purseSpent = Math.max(0, auction.purse - team.purseRemaining);

    const { passKey: _teamKey, ownerPhone: _hiddenPhone, ...safeTeam } = team;

    return {
      ...safeTeam,
      ...(includeOrganizerFields ? { ownerPhone: team.ownerPhone || '' } : {}),
      players: sortedPlayers,
      passKey: undefined, // never expose passKeys on public/live snapshot
      purseSpent: hidePurse ? null : purseSpent,
      purseRemaining: hidePurse ? null : team.purseRemaining,
      purseHidden: hidePurse,
      maxAffordableBid: hidePurse ? null : eligibility.maxAffordableBid,
      reserveRequired: hidePurse ? null : eligibility.reserveRequired,
      slotsLeft: eligibility.slotsLeft,
      overseasCount: eligibility.overseasCount,
      roleBalance,
      eligibility: {
        eligible: eligibility.eligible,
        reason: eligibility.reason,
      },
    };
  });

  const progress = {
    total: 0,
    available: 0,
    live: 0,
    sold: 0,
    unsold: 0,
    retained: 0,
    pending: 0,
  };
  for (const p of playersRaw) {
    progress[p.status] = (progress[p.status] || 0) + 1;
    if (p.status !== 'pending') {
      progress.total += 1;
    }
  }

  const upcomingPlayers = playersRaw.filter((p) => p.status === 'available');
  const unsoldPlayers = playersRaw.filter((p) => p.status === 'unsold');
  const soldPlayers = playersRaw
    .filter((p) => p.status === 'sold')
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  const retainedPlayers = playersRaw
    .filter((p) => p.status === 'retained')
    .sort((a, b) => (b.soldPrice || 0) - (a.soldPrice || 0));
  const recentSold = soldPlayers.slice(0, 10);

  const { passKey: _hiddenKey, organizer: _hiddenOrg, ...safeAuction } = auction;

  const presence = includeOrganizerFields
    ? buildPresenceSnapshot(auction._id)
    : auction.settings?.showViewerCountPublicly
    ? { watchingNow: buildPresenceSnapshot(auction._id).watchingNow }
    : null;

  return {
    auction: safeAuction,
    pickedPlayer,
    currentPlayer,
    leadingTeam: leadingTeamRaw
      ? {
          _id: leadingTeamRaw._id,
          name: leadingTeamRaw.name,
          shortName: leadingTeamRaw.shortName,
          color: leadingTeamRaw.color,
          logo: leadingTeamRaw.logo,
          ownerName: leadingTeamRaw.ownerName || '',
          captainName: leadingTeamRaw.captainName || '',
        }
      : null,
    nextBidAmount,
    currentIncrement,
    bids,
    teams,
    progress,
    upcomingPlayers,
    unsoldPlayers,
    soldPlayers,
    retainedPlayers,
    recentSold,
    presence,
  };
}
