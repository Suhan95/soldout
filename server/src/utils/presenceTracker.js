import { Auction } from '../models/Auction.js';
import { Team } from '../models/Team.js';
import { logActivity } from './activityLogger.js';

// In-memory presence map per auctionId:
// auctionId -> {
//   sessions: Map<clientSessionId, { role: 'organizer'|'owner'|'spectator', teamId: string|null, sockets: Set<string>, lastSeen: number }>,
//   uniqueViewerIds: Set<string>,
//   peakViewers: number,
//   totalTeams: number,
//   throttleTimer: NodeJS.Timeout | null,
//   pendingEmit: boolean,
// }
const auctionPresence = new Map();

async function getAuctionPresenceState(auctionId) {
  const key = String(auctionId);
  let state = auctionPresence.get(key);
  if (!state) {
    const auction = await Auction.findById(key).select('peakViewers').lean().catch(() => null);
    const totalTeams = await Team.countDocuments({ auction: key }).catch(() => 0);
    state = {
      sessions: new Map(),
      uniqueViewerIds: new Set(),
      peakViewers: auction?.peakViewers || 0,
      totalTeams,
      throttleTimer: null,
      pendingEmit: false,
    };
    auctionPresence.set(key, state);
  }
  return state;
}

export function buildPresenceSnapshot(auctionId) {
  const state = auctionPresence.get(String(auctionId));
  if (!state) {
    return {
      watchingNow: 0,
      spectatorsOnline: 0,
      ownersOnline: 0,
      totalTeams: 0,
      onlineTeamIds: [],
      peakViewers: 0,
      totalUniqueViewers: 0,
    };
  }

  let spectatorsOnline = 0;
  const onlineTeamIds = new Set();
  const activeOwnerSessions = new Set();

  for (const [sessionId, info] of state.sessions.entries()) {
    if (info.sockets.size === 0) continue;
    if (info.role === 'owner') {
      activeOwnerSessions.add(sessionId);
      if (info.teamId) onlineTeamIds.add(String(info.teamId));
    } else if (info.role === 'spectator') {
      spectatorsOnline += 1;
    }
  }

  const watchingNow = spectatorsOnline + activeOwnerSessions.size;

  return {
    watchingNow,
    spectatorsOnline,
    ownersOnline: onlineTeamIds.size,
    totalTeams: state.totalTeams,
    onlineTeamIds: Array.from(onlineTeamIds),
    peakViewers: state.peakViewers,
    totalUniqueViewers: state.uniqueViewerIds.size,
  };
}

async function emitPresenceNow(io, auctionId) {
  const key = String(auctionId);
  const state = auctionPresence.get(key);
  if (!state || !io) return;

  // Refresh totalTeams periodically in case teams were added
  state.totalTeams = await Team.countDocuments({ auction: key }).catch(() => state.totalTeams);
  const snapshot = buildPresenceSnapshot(key);

  // Organizer-only full breakdown
  io.to(`organizer:${key}`).emit('presence:update', snapshot);

  // Optional public viewer count ONLY if organizer explicitly enabled it
  const auction = await Auction.findById(key)
    .select('settings.showViewerCountPublicly')
    .lean()
    .catch(() => null);
  if (auction?.settings?.showViewerCountPublicly) {
    io.to(`auction:${key}`).emit('public:viewer_count', {
      watchingNow: snapshot.watchingNow,
    });
  }
}

export function schedulePresenceEmit(io, auctionId) {
  const key = String(auctionId);
  const state = auctionPresence.get(key);
  if (!state || !io) return;

  if (state.throttleTimer) {
    state.pendingEmit = true;
    return;
  }

  emitPresenceNow(io, key).catch(() => {});
  state.throttleTimer = setTimeout(() => {
    state.throttleTimer = null;
    if (state.pendingEmit) {
      state.pendingEmit = false;
      schedulePresenceEmit(io, key);
    }
  }, 2500);
}

export async function registerViewerSocket(io, { auctionId, socketId, clientSessionId, role = 'spectator', teamId = null }) {
  if (!auctionId || !socketId) return;
  const key = String(auctionId);
  const sessionKey = String(clientSessionId || socketId);
  const state = await getAuctionPresenceState(key);

  let entry = state.sessions.get(sessionKey);
  if (!entry) {
    entry = {
      role,
      teamId: teamId ? String(teamId) : null,
      sockets: new Set(),
      lastSeen: Date.now(),
    };
    state.sessions.set(sessionKey, entry);
  } else {
    // Upgrade role if needed (e.g., if socket identifies as owner/organizer)
    entry.role = role;
    if (teamId) entry.teamId = String(teamId);
    entry.lastSeen = Date.now();
  }
  entry.sockets.add(socketId);

  if (role === 'owner' || role === 'spectator') {
    state.uniqueViewerIds.add(sessionKey);
  }

  const snapshot = buildPresenceSnapshot(key);
  if (snapshot.watchingNow > state.peakViewers) {
    const prevPeak = state.peakViewers;
    state.peakViewers = snapshot.watchingNow;
    Auction.updateOne({ _id: key, peakViewers: { $lt: state.peakViewers } }, { $set: { peakViewers: state.peakViewers } }).catch(
      () => {}
    );
    if (state.peakViewers >= 2 && state.peakViewers > prevPeak) {
      logActivity(key, 'viewer_peak', `New peak live viewers reached: ${state.peakViewers}`, {
        peakViewers: state.peakViewers,
        ownersOnline: snapshot.ownersOnline,
        spectatorsOnline: snapshot.spectatorsOnline,
      });
    }
  }

  schedulePresenceEmit(io, key);
}

export function unregisterViewerSocket(io, { auctionId, socketId }) {
  if (!auctionId || !socketId) return;
  const key = String(auctionId);
  const state = auctionPresence.get(key);
  if (!state) return;

  let changed = false;
  for (const [sessionKey, entry] of state.sessions.entries()) {
    if (entry.sockets.delete(socketId)) {
      changed = true;
      if (entry.sockets.size === 0) {
        state.sessions.delete(sessionKey);
      }
    }
  }

  if (changed) {
    schedulePresenceEmit(io, key);
  }
}
