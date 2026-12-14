import express from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { Auction } from '../models/Auction.js';
import { Team } from '../models/Team.js';
import { Player } from '../models/Player.js';
import { Bid } from '../models/Bid.js';
import { JoinRequest } from '../models/JoinRequest.js';
import { requireAuth, verifyAuctionOwnership, verifyOwnerToken, signOwnerToken } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import {
  withAuctionLock,
  getNextIncrement,
  computeTeamEligibility,
  buildLiveStateSnapshot,
} from '../utils/auctionEngine.js';
import { logActivity } from '../utils/activityLogger.js';

const router = express.Router();

const pickSchema = z.object({
  mode: z.enum(['random', 'category', 'manual']),
  category: z.string().trim().optional(),
  role: z.string().trim().optional(),
  playerId: z.string().trim().optional(),
});

const startBiddingSchema = z.object({
  playerId: z.string().trim().optional(),
});

const bidSchema = z.object({
  teamId: z.string().min(1, 'Team is required'),
  customAmount: z.number().min(0).optional(),
});

async function computeChecklist(auction) {
  const [teams, players] = await Promise.all([
    Team.find({ auction: auction._id })
      .select('name shortName color passKey keyRevoked claimed joinStatus ownerName captainName players')
      .lean(),
    Player.find({ auction: auction._id }).select('status role category isOverseas').lean(),
  ]);

  const activeKeyTeams = teams.filter((t) => Boolean(t.passKey) && !t.keyRevoked);
  const hasMinTeams = teams.length >= 2 && activeKeyTeams.length === teams.length;

  const availableCount = players.filter((p) => p.status === 'available').length;
  const retainedCount = players.filter((p) => p.status === 'retained').length;
  const pendingCount = players.filter((p) => p.status === 'pending').length;
  const soldCount = players.filter((p) => p.status === 'sold').length;
  const requiredMinPlayers = Math.max(2, teams.length || 2);
  const hasMinPlayers = availableCount >= requiredMinPlayers;

  const rulesConfigured =
    Number(auction.purse) >= 1000 &&
    Number(auction.minSquad) >= 1 &&
    Number(auction.minSquad) <= Number(auction.maxSquad) &&
    Array.isArray(auction.incrementRules) &&
    auction.incrementRules.length >= 1;

  const joinedCount = teams.filter((t) => t.joinStatus === 'approved' || t.claimed).length;
  const approvedCount = teams.filter((t) => t.joinStatus === 'approved').length;

  const items = [
    {
      id: 'teams',
      label: 'At least 2 teams created with active pass keys',
      ok: hasMinTeams,
      required: true,
      detail: `${activeKeyTeams.length}/${teams.length} teams have active pass keys (min 2 teams required)`,
    },
    {
      id: 'players',
      label: 'Minimum approved players registered in pool',
      ok: hasMinPlayers,
      required: true,
      detail: `${availableCount} available (${retainedCount} retained, ${pendingCount} pending) · min ${requiredMinPlayers} needed`,
    },
    {
      id: 'rules',
      label: 'Purse, min/max squad size, and increment rules configured',
      ok: rulesConfigured,
      required: true,
      detail: `Purse ${auction.purse.toLocaleString('en-IN')} · Squad ${auction.minSquad}–${auction.maxSquad} · ${auction.incrementRules?.length || 0} increment tier(s)`,
    },
    {
      id: 'retentions',
      label: 'Pre-auction retentions verified',
      ok: true,
      required: false,
      detail:
        retainedCount > 0
          ? `${retainedCount} retained player${retainedCount > 1 ? 's' : ''} locked to squads`
          : 'No pre-auction retentions (optional)',
    },
    {
      id: 'joined',
      label: 'Team owners approved for live auction (warning if 0 approved)',
      ok: teams.length > 0 && approvedCount > 0 && approvedCount === teams.length,
      required: false,
      allowStartAnyway: true,
      detail:
        approvedCount === 0
          ? 'Warning: 0 approved team owners yet. Owners wait for approval before entering (you can start anyway).'
          : `${approvedCount}/${teams.length} team owners approved`,
    },
  ];

  const readyToStart = hasMinTeams && hasMinPlayers && rulesConfigured;

  return {
    readyToStart,
    items,
    teamsStatus: teams.map((t) => ({
      _id: t._id,
      name: t.name,
      shortName: t.shortName,
      color: t.color,
      claimed: Boolean(t.claimed),
      joinStatus: t.joinStatus || 'not_joined',
      ownerName: t.ownerName || '',
      captainName: t.captainName || '',
      hasKey: Boolean(t.passKey) && !t.keyRevoked,
    })),
    summary: {
      teamCount: teams.length,
      availableCount,
      retainedCount,
      pendingCount,
      soldCount,
      joinedCount,
      approvedCount,
    },
  };
}

function emitRoom(req, auctionId, event, payload) {
  const io = req.app.get('io');
  if (io) {
    io.to(`auction:${auctionId}`).emit(event, payload);
  }
}

const organizerOnly = [requireAuth, verifyAuctionOwnership('id')];

// Public / Owner / Organizer live state snapshot
router.get(
  '/:id/live-state',
  asyncHandler(async (req, res) => {
    const viewerTeamId = req.query.viewerTeamId ? String(req.query.viewerTeamId) : null;
    const role = String(req.query.role || 'spectator');
    const maskOtherPurses = role === 'owner';
    let includeOrganizerFields = false;

    if (role === 'owner') {
      const ownerToken =
        (req.headers['x-owner-token'] && String(req.headers['x-owner-token'])) ||
        (req.headers.authorization?.startsWith('Bearer ')
          ? req.headers.authorization.slice(7).trim()
          : '');
      await verifyOwnerToken(ownerToken, req.params.id, viewerTeamId);
    } else if (role === 'organizer') {
      const authHeader = req.headers.authorization || '';
      if (authHeader.startsWith('Bearer ')) {
        try {
          const decoded = jwt.verify(authHeader.slice(7).trim(), env.jwtSecret);
          const auc = await Auction.findById(req.params.id).select('organizer').lean();
          if (auc && decoded.userId && String(auc.organizer) === String(decoded.userId)) {
            includeOrganizerFields = true;
          }
        } catch {
          // ignore
        }
      }
    }

    const snapshot = await buildLiveStateSnapshot(req.params.id, {
      viewerTeamId,
      maskOtherPurses,
      includeOrganizerFields,
    });
    if (!snapshot) {
      throw new AppError('Auction not found.', 404);
    }

    res.json({ success: true, data: snapshot });
  })
);

// Organizer: List join requests & team owner status
router.get(
  '/:id/join-requests',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const [requests, teams] = await Promise.all([
      JoinRequest.find({ auction: req.auction._id })
        .populate('team', 'name shortName color logo joinStatus claimed')
        .sort({ createdAt: -1 })
        .lean(),
      Team.find({ auction: req.auction._id })
        .select('name shortName color logo joinStatus claimed ownerName captainName ownerPhoto captainPhoto ownerPhone')
        .sort({ createdAt: 1 })
        .lean(),
    ]);

    const pendingCount = requests.filter((r) => r.status === 'pending').length;
    res.json({ success: true, data: { requests, teams, pendingCount } });
  })
);

// Organizer: Approve a join request
router.post(
  '/:id/join-requests/:requestId/approve',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const reqDoc = await JoinRequest.findOne({
      auction: req.auction._id,
      $or: [
        { requestId: req.params.requestId },
        ...(req.params.requestId.match(/^[a-fA-F0-9]{24}$/) ? [{ _id: req.params.requestId }] : []),
      ],
    });
    if (!reqDoc) {
      throw new AppError('Join request not found.', 404);
    }
    if (reqDoc.status !== 'pending') {
      throw new AppError(`Cannot approve request with status "${reqDoc.status}".`, 400);
    }

    const team = await Team.findOne({ _id: reqDoc.team, auction: req.auction._id });
    if (!team) {
      throw new AppError('Team not found.', 404);
    }

    const allowCoOwner = Boolean(req.auction.settings?.allowCoOwnerDevice);
    if (!allowCoOwner && team.joinStatus === 'approved') {
      team.ownerTokenVersion = (team.ownerTokenVersion || 1) + 1;
      await JoinRequest.updateMany(
        { auction: req.auction._id, team: team._id, status: 'approved', _id: { $ne: reqDoc._id } },
        { $set: { status: 'removed', rejectionReason: 'Replaced by another approved owner session.' } }
      );
    }

    const activeVersion = team.ownerTokenVersion || 1;
    team.ownerName = reqDoc.ownerName;
    team.captainName = reqDoc.captainName;
    team.ownerPhone = reqDoc.ownerPhone || '';
    if (reqDoc.ownerPhoto) team.ownerPhoto = reqDoc.ownerPhoto;
    if (reqDoc.captainPhoto) team.captainPhoto = reqDoc.captainPhoto;
    if (reqDoc.teamLogo && req.auction.settings?.allowOwnerTeamLogo) {
      team.logo = reqDoc.teamLogo;
    }
    team.joinStatus = 'approved';
    team.claimed = true;
    team.rejectionReason = '';
    await team.save();

    reqDoc.status = 'approved';
    reqDoc.rejectionReason = '';
    reqDoc.tokenVersion = activeVersion;
    await reqDoc.save();

    const ownerToken = signOwnerToken({
      auctionId: req.auction._id,
      teamId: team._id,
      requestId: reqDoc.requestId,
      version: activeVersion,
    });

    await logActivity(
      req.auction._id,
      'owner_approved',
      `Approved ${reqDoc.ownerName} (Captain: ${reqDoc.captainName}) for ${team.name}`,
      { teamId: String(team._id), teamName: team.name, ownerName: reqDoc.ownerName }
    );

    const io = req.app.get('io');
    const snapshot = await buildLiveStateSnapshot(req.auction._id);
    if (io) {
      if (!allowCoOwner) {
        io.to(`owner:${team._id}`).emit('owner:removed', {
          teamId: String(team._id),
          replacedByRequestId: reqDoc.requestId,
          reason: 'A new owner session was approved for this team.',
        });
      }
      io.to(`join:${reqDoc.requestId}`).emit('owner:approved', {
        requestId: reqDoc.requestId,
        auctionId: String(req.auction._id),
        teamId: String(team._id),
        ownerToken,
        team: {
          _id: team._id,
          name: team.name,
          ownerName: team.ownerName,
          captainName: team.captainName,
        },
      });
      io.to(`organizer:${req.auction._id}`).emit('owner:approved', {
        requestId: reqDoc.requestId,
        teamId: String(team._id),
      });
      io.to(`auction:${req.auction._id}`).emit('team:update', { snapshot });
    }

    res.json({ success: true, data: { request: reqDoc, team } });
  })
);

// Organizer: Reject a join request
router.post(
  '/:id/join-requests/:requestId/reject',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const reason = String(req.body?.reason || '').trim().slice(0, 240);
    const reqDoc = await JoinRequest.findOne({
      auction: req.auction._id,
      $or: [
        { requestId: req.params.requestId },
        ...(req.params.requestId.match(/^[a-fA-F0-9]{24}$/) ? [{ _id: req.params.requestId }] : []),
      ],
    });
    if (!reqDoc) {
      throw new AppError('Join request not found.', 404);
    }
    if (reqDoc.status !== 'pending') {
      throw new AppError(`Cannot reject request with status "${reqDoc.status}".`, 400);
    }

    reqDoc.status = 'rejected';
    reqDoc.rejectionReason = reason || 'Rejected by organizer.';
    await reqDoc.save();

    const team = await Team.findOne({ _id: reqDoc.team, auction: req.auction._id });
    if (team && team.joinStatus !== 'approved') {
      team.joinStatus = 'rejected';
      team.rejectionReason = reqDoc.rejectionReason;
      await team.save();
    }

    await logActivity(
      req.auction._id,
      'owner_rejected',
      `Rejected join request for ${team?.name || 'Team'} from ${reqDoc.ownerName}${reason ? ` (${reason})` : ''}`,
      { teamId: String(reqDoc.team), ownerName: reqDoc.ownerName, reason }
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`join:${reqDoc.requestId}`).emit('owner:rejected', {
        requestId: reqDoc.requestId,
        reason: reqDoc.rejectionReason,
      });
      io.to(`organizer:${req.auction._id}`).emit('owner:rejected', {
        requestId: reqDoc.requestId,
      });
    }

    res.json({ success: true, data: { request: reqDoc } });
  })
);

// Organizer: Edit owner/captain details on a join request (and team if approved)
router.put(
  '/:id/join-requests/:requestId',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const editSchema = z.object({
      ownerName: z.string().trim().min(2).max(80),
      captainName: z.string().trim().min(2).max(80),
      ownerPhone: z.string().trim().max(30).optional().default(''),
    });
    const parsed = editSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid details.', 400);
    }

    const reqDoc = await JoinRequest.findOne({
      auction: req.auction._id,
      $or: [
        { requestId: req.params.requestId },
        ...(req.params.requestId.match(/^[a-fA-F0-9]{24}$/) ? [{ _id: req.params.requestId }] : []),
      ],
    });
    if (!reqDoc) {
      throw new AppError('Join request not found.', 404);
    }

    reqDoc.ownerName = parsed.data.ownerName;
    reqDoc.captainName = parsed.data.captainName;
    reqDoc.ownerPhone = parsed.data.ownerPhone;
    await reqDoc.save();

    const team = await Team.findOne({ _id: reqDoc.team, auction: req.auction._id });
    if (team && (reqDoc.status === 'approved' || team.joinStatus !== 'approved')) {
      team.ownerName = parsed.data.ownerName;
      team.captainName = parsed.data.captainName;
      team.ownerPhone = parsed.data.ownerPhone;
      await team.save();
    }

    const io = req.app.get('io');
    if (io) {
      const snapshot = await buildLiveStateSnapshot(req.auction._id);
      io.to(`auction:${req.auction._id}`).emit('team:update', { snapshot });
    }

    res.json({ success: true, data: { request: reqDoc, team } });
  })
);

// Organizer: Remove / kick active owner from a team
router.post(
  '/:id/teams/:teamId/remove-owner',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const team = await Team.findOne({ _id: req.params.teamId, auction: req.auction._id });
    if (!team) {
      throw new AppError('Team not found.', 404);
    }

    const prevOwner = team.ownerName;
    team.ownerTokenVersion = (team.ownerTokenVersion || 1) + 1;
    team.joinStatus = 'removed';
    team.claimed = false;
    team.ownerName = '';
    team.captainName = '';
    team.ownerPhoto = '';
    team.captainPhoto = '';
    team.ownerPhone = '';
    team.rejectionReason = 'Removed by organizer.';
    await team.save();

    await JoinRequest.updateMany(
      { auction: req.auction._id, team: team._id, status: { $in: ['approved', 'pending'] } },
      { $set: { status: 'removed', rejectionReason: 'Removed by organizer.' } }
    );

    await logActivity(
      req.auction._id,
      'owner_removed',
      `Removed owner${prevOwner ? ` (${prevOwner})` : ''} from ${team.name}`,
      { teamId: String(team._id), teamName: team.name, prevOwner }
    );

    const io = req.app.get('io');
    const snapshot = await buildLiveStateSnapshot(req.auction._id);
    if (io) {
      io.to(`owner:${team._id}`).emit('owner:removed', {
        teamId: String(team._id),
        reason: 'Your owner session was removed by the organizer.',
      });
      io.to(`organizer:${req.auction._id}`).emit('owner:removed', {
        teamId: String(team._id),
      });
      io.to(`auction:${req.auction._id}`).emit('team:update', { snapshot });
    }

    res.json({ success: true, data: { team, snapshot } });
  })
);

// Pre-start checklist
router.get(
  '/:id/checklist',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const checklist = await computeChecklist(req.auction);
    res.json({ success: true, data: { auction: req.auction, ...checklist } });
  })
);

// Transition draft -> ready
router.post(
  '/:id/mark-ready',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    if (req.auction.status !== 'draft' && req.auction.status !== 'ready') {
      throw new AppError('Auction can only be marked ready before it starts.', 400);
    }
    const checklist = await computeChecklist(req.auction);
    if (!checklist.readyToStart) {
      throw new AppError('Complete all required pre-start checklist items first.', 400);
    }
    req.auction.status = 'ready';
    await req.auction.save();
    res.json({ success: true, data: { auction: req.auction } });
  })
);

// Start Auction: draft|ready -> live
router.post(
  '/:id/start',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const auction = req.auction;
    if (auction.status === 'live') {
      throw new AppError('Auction is already live.', 400);
    }
    if (!['draft', 'ready'].includes(auction.status)) {
      throw new AppError(`Cannot start an auction with status "${auction.status}".`, 400);
    }

    const checklist = await computeChecklist(auction);
    if (!checklist.readyToStart) {
      const failing = checklist.items.find((i) => i.required && !i.ok);
      throw new AppError(failing?.detail || 'Pre-start checklist requirements not met.', 400);
    }

    auction.status = 'live';
    await auction.save();
    await logActivity(auction._id, 'auction_started', `Auction "${auction.name}" started`);

    const snapshot = await buildLiveStateSnapshot(auction._id);
    emitRoom(req, auction._id, 'auction:started', {
      auctionId: String(auction._id),
      status: 'live',
      snapshot,
    });

    res.json({ success: true, data: snapshot });
  })
);

// Pause Auction
router.post(
  '/:id/pause',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const auction = req.auction;
    if (auction.status !== 'live') {
      throw new AppError('Only a live auction can be paused.', 400);
    }
    auction.status = 'paused';
    await auction.save();
    await logActivity(auction._id, 'auction_paused', 'Auction paused');

    const snapshot = await buildLiveStateSnapshot(auction._id);
    emitRoom(req, auction._id, 'auction:paused', { auctionId: String(auction._id), snapshot });
    res.json({ success: true, data: snapshot });
  })
);

// Resume Auction
router.post(
  '/:id/resume',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const auction = req.auction;
    if (auction.status !== 'paused') {
      throw new AppError('Only a paused auction can be resumed.', 400);
    }
    auction.status = 'live';
    await auction.save();
    await logActivity(auction._id, 'auction_resumed', 'Auction resumed');

    const snapshot = await buildLiveStateSnapshot(auction._id);
    emitRoom(req, auction._id, 'auction:resumed', { auctionId: String(auction._id), snapshot });
    res.json({ success: true, data: snapshot });
  })
);

// Complete Auction
router.post(
  '/:id/complete',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const auction = req.auction;
    if (!['live', 'paused'].includes(auction.status)) {
      throw new AppError('Only a live or paused auction can be completed.', 400);
    }
    if (auction.liveState?.currentPlayer) {
      throw new AppError('Resolve the current live player (SOLD or UNSOLD) before completing the auction.', 400);
    }
    auction.status = 'completed';
    auction.liveState.pickedPlayer = null;
    await auction.save();
    await logActivity(auction._id, 'auction_completed', 'Auction completed');

    const snapshot = await buildLiveStateSnapshot(auction._id);
    emitRoom(req, auction._id, 'auction:completed', { auctionId: String(auction._id), snapshot });
    res.json({ success: true, data: snapshot });
  })
);

// Pick next player (reveal stage before START BIDDING)
router.post(
  '/:id/pick-player',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const parsed = pickSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid player selection request.', 400);
    }

    const result = await withAuctionLock(req.params.id, async () => {
      const auction = await Auction.findById(req.params.id);
      if (auction.status !== 'live') {
        throw new AppError('Auction must be live to select a player.', 400);
      }
      if (auction.liveState?.currentPlayer) {
        throw new AppError('A player is already live on the block. Finish their round first.', 400);
      }

      const { mode, category, role, playerId } = parsed.data;
      const filter = { auction: auction._id, status: 'available' };
      if (role && role !== 'all') filter.role = role;
      if (category && category !== 'all') filter.category = category;

      let chosen = null;
      if (mode === 'manual') {
        if (!playerId) {
          throw new AppError('Please choose a player for manual selection.', 400);
        }
        chosen = await Player.findOne({ _id: playerId, auction: auction._id, status: 'available' });
        if (!chosen) {
          throw new AppError('Selected player is not available in the auction pool.', 400);
        }
      } else {
        const candidates = await Player.find(filter);
        if (!candidates.length) {
          throw new AppError('No available players match the selected filter.', 404);
        }
        const idx = Math.floor(Math.random() * candidates.length);
        chosen = candidates[idx];
      }

      auction.liveState.pickedPlayer = chosen._id;
      await auction.save();

      const snapshot = await buildLiveStateSnapshot(auction._id);
      return { chosen, snapshot };
    });

    emitRoom(req, req.params.id, 'player:picked', {
      pickedPlayer: result.pickedPlayer || result.chosen,
      snapshot: result.snapshot,
    });

    res.json({ success: true, data: result.snapshot });
  })
);

// Clear picked player before opening bidding
router.post(
  '/:id/clear-pick',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const auction = await Auction.findById(req.params.id);
    if (auction.liveState?.currentPlayer) {
      throw new AppError('Cannot clear while bidding is already live.', 400);
    }
    auction.liveState.pickedPlayer = null;
    await auction.save();

    const snapshot = await buildLiveStateSnapshot(auction._id);
    emitRoom(req, req.params.id, 'player:picked', { pickedPlayer: null, snapshot });
    res.json({ success: true, data: snapshot });
  })
);

// START BIDDING on the picked player -> sets player.status = 'live' (strictly max 1 live player)
router.post(
  '/:id/start-bidding',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const parsed = startBiddingSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new AppError('Invalid start bidding payload.', 400);
    }

    const result = await withAuctionLock(req.params.id, async () => {
      const auction = await Auction.findById(req.params.id);
      if (auction.status !== 'live') {
        throw new AppError('Auction must be live before starting bidding on a player.', 400);
      }

      const existingLiveCount = await Player.countDocuments({ auction: auction._id, status: 'live' });
      if (existingLiveCount > 0 || auction.liveState?.currentPlayer) {
        throw new AppError('Only one player can be live at a time per auction.', 409);
      }

      const targetPlayerId = parsed.data.playerId || auction.liveState?.pickedPlayer;
      if (!targetPlayerId) {
        throw new AppError('Please pick a player first before starting bidding.', 400);
      }

      const player = await Player.findOneAndUpdate(
        { _id: targetPlayerId, auction: auction._id, status: 'available' },
        { $set: { status: 'live' } },
        { new: true }
      );

      if (!player) {
        throw new AppError('Player is no longer available to go live.', 409);
      }

      auction.liveState.pickedPlayer = null;
      auction.liveState.currentPlayer = player._id;
      auction.liveState.currentBid = player.basePrice;
      auction.liveState.leadingTeam = null;
      auction.liveState.timerEndsAt = auction.settings?.timerEnabled
        ? new Date(Date.now() + (auction.settings.timerSeconds || 30) * 1000)
        : null;
      await auction.save();

      const snapshot = await buildLiveStateSnapshot(auction._id);
      await logActivity(auction._id, 'player_unsold', `${player.name} marked UNSOLD`, {
        playerId: String(player._id),
      });
      return { player, snapshot };
    });

    const eventPayload = {
      player: result.player,
      currentBid: result.player.basePrice,
      leadingTeam: null,
      nextBidAmount: result.player.basePrice,
      snapshot: result.snapshot,
    };
    emitRoom(req, req.params.id, 'player:live', eventPayload);
    emitRoom(req, req.params.id, 'bidding:opened', eventPayload);

    res.json({ success: true, data: result.snapshot });
  })
);

// Record a bid for a team (tap team button or custom amount)
router.post(
  '/:id/bid',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const parsed = bidSchema.safeParse({
      teamId: req.body.teamId,
      customAmount:
        req.body.customAmount !== undefined && req.body.customAmount !== ''
          ? Number(req.body.customAmount)
          : undefined,
    });
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid bid request.', 400);
    }

    const result = await withAuctionLock(req.params.id, async () => {
      const auction = await Auction.findById(req.params.id);
      if (auction.status !== 'live') {
        throw new AppError('Auction must be live (not paused or completed) to record bids.', 400);
      }
      if (!auction.liveState?.currentPlayer) {
        throw new AppError('No player is currently live for bidding.', 400);
      }

      const [player, team] = await Promise.all([
        Player.findOne({ _id: auction.liveState.currentPlayer, auction: auction._id, status: 'live' }),
        Team.findOne({ _id: parsed.data.teamId, auction: auction._id }).populate('players', 'isOverseas'),
      ]);

      if (!player) {
        throw new AppError('Current live player record could not be found.', 404);
      }
      if (!team) {
        throw new AppError('Selected team does not belong to this auction.', 404);
      }

      const hasLeading = Boolean(auction.liveState.leadingTeam);
      let bidAmount;

      if (parsed.data.customAmount !== undefined) {
        bidAmount = Math.round(parsed.data.customAmount);
        if (!hasLeading && bidAmount < player.basePrice) {
          throw new AppError(
            `Opening bid cannot be less than base price (${player.basePrice}).`,
            400
          );
        }
        if (hasLeading && bidAmount <= auction.liveState.currentBid) {
          throw new AppError(
            `Custom bid must be higher than current bid (${auction.liveState.currentBid}).`,
            400
          );
        }
      } else if (!hasLeading) {
        bidAmount = player.basePrice;
      } else {
        const increment = getNextIncrement(auction.liveState.currentBid, auction.incrementRules);
        bidAmount = auction.liveState.currentBid + increment;
      }

      const eligibility = computeTeamEligibility(team, auction, player, bidAmount);
      if (!eligibility.eligible) {
        throw new AppError(eligibility.reason || `${team.name} cannot place this bid.`, 400);
      }

      const bid = await Bid.create({
        auction: auction._id,
        player: player._id,
        team: team._id,
        amount: bidAmount,
        round: auction.liveState.reauctionRound || 0,
      });

      const updatedAuction = await Auction.findOneAndUpdate(
        {
          _id: auction._id,
          status: 'live',
          'liveState.currentPlayer': player._id,
          'liveState.currentBid': auction.liveState.currentBid,
        },
        {
          $set: {
            'liveState.currentBid': bidAmount,
            'liveState.leadingTeam': team._id,
            'liveState.timerEndsAt': auction.settings?.timerEnabled
              ? new Date(Date.now() + (auction.settings.timerSeconds || 30) * 1000)
              : null,
          },
        },
        { new: true }
      );

      if (!updatedAuction) {
        await Bid.deleteOne({ _id: bid._id });
        throw new AppError('Concurrent state change detected. Please try again.', 409);
      }

      const snapshot = await buildLiveStateSnapshot(auction._id);
      await logActivity(auction._id, 'bid', `${team.name} bid ${bidAmount} for ${player.name}`, {
        playerId: String(player._id),
        teamId: String(team._id),
        amount: bidAmount,
      });
      return { bid, team, bidAmount, snapshot };
    });

    emitRoom(req, req.params.id, 'bid:update', {
      bidId: result.bid._id,
      teamId: String(result.team._id),
      teamName: result.team.name,
      amount: result.bidAmount,
      snapshot: result.snapshot,
    });

    res.json({ success: true, data: result.snapshot });
  })
);

// Undo last bid in the current live round
router.post(
  '/:id/undo-bid',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const result = await withAuctionLock(req.params.id, async () => {
      const auction = await Auction.findById(req.params.id);
      if (auction.status !== 'live') {
        throw new AppError('Auction must be live to undo a bid.', 400);
      }
      if (!auction.liveState?.currentPlayer) {
        throw new AppError('No live player round is active.', 400);
      }

      const player = await Player.findOne({
        _id: auction.liveState.currentPlayer,
        auction: auction._id,
        status: 'live',
      });
      if (!player) {
        throw new AppError('Live player not found.', 404);
      }

      const round = auction.liveState.reauctionRound || 0;
      const latestBid = await Bid.findOne({
        auction: auction._id,
        player: player._id,
        round,
        undone: false,
      }).sort({ timestamp: -1, _id: -1 });

      if (!latestBid) {
        throw new AppError('No bids to undo for this player.', 400);
      }

      latestBid.undone = true;
      await latestBid.save();

      const previousBid = await Bid.findOne({
        auction: auction._id,
        player: player._id,
        round,
        undone: false,
      }).sort({ timestamp: -1, _id: -1 });

      auction.liveState.currentBid = previousBid ? previousBid.amount : player.basePrice;
      auction.liveState.leadingTeam = previousBid ? previousBid.team : null;
      await auction.save();

      const snapshot = await buildLiveStateSnapshot(auction._id);
      await logActivity(
        auction._id,
        'bid_undo',
        `Undid bid of ${latestBid.amount} for ${player.name}`,
        { playerId: String(player._id), amount: latestBid.amount }
      );
      return { latestBid, snapshot };
    });

    emitRoom(req, req.params.id, 'bid:undo', {
      undoneBidId: String(result.latestBid._id),
      snapshot: result.snapshot,
    });

    res.json({ success: true, data: result.snapshot });
  })
);

// Mark current live player SOLD to leadingTeam
router.post(
  '/:id/sold',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const result = await withAuctionLock(req.params.id, async () => {
      const auction = await Auction.findById(req.params.id);
      if (auction.status !== 'live') {
        throw new AppError('Auction must be live to mark a player SOLD.', 400);
      }
      if (!auction.liveState?.currentPlayer) {
        throw new AppError('No player is currently live.', 400);
      }
      if (!auction.liveState?.leadingTeam) {
        throw new AppError('No team has placed a bid yet. Mark UNSOLD if nobody is bidding.', 400);
      }

      const [player, team] = await Promise.all([
        Player.findOne({ _id: auction.liveState.currentPlayer, auction: auction._id, status: 'live' }),
        Team.findOne({ _id: auction.liveState.leadingTeam, auction: auction._id }).populate('players', 'isOverseas'),
      ]);

      if (!player || !team) {
        throw new AppError('Live player or leading team not found.', 404);
      }

      const soldPrice = auction.liveState.currentBid;
      const slotsLeftAfter = Math.max(0, auction.minSquad - (team.players.length + 1));
      const reserveNeeded = slotsLeftAfter * (auction.settings?.minBasePrice || 0);

      if (team.players.length >= auction.maxSquad) {
        throw new AppError(`${team.name} squad is already full.`, 400);
      }

      const updatedTeam = await Team.findOneAndUpdate(
        {
          _id: team._id,
          purseRemaining: { $gte: soldPrice + reserveNeeded },
        },
        {
          $inc: { purseRemaining: -soldPrice },
          $addToSet: { players: player._id },
        },
        { new: true }
      );

      if (!updatedTeam) {
        throw new AppError(
          `${team.name} lacks sufficient purse or min-slot reserve to complete this purchase.`,
          400
        );
      }

      player.status = 'sold';
      player.soldTo = team._id;
      player.soldPrice = soldPrice;
      await player.save();

      auction.liveState.currentPlayer = null;
      auction.liveState.pickedPlayer = null;
      auction.liveState.currentBid = 0;
      auction.liveState.leadingTeam = null;
      auction.liveState.timerEndsAt = null;
      await auction.save();

      const snapshot = await buildLiveStateSnapshot(auction._id);
      await logActivity(
        auction._id,
        'player_sold',
        `${player.name} SOLD to ${updatedTeam.name} for ${soldPrice}`,
        { playerId: String(player._id), teamId: String(updatedTeam._id), soldPrice }
      );
      return { player, team: updatedTeam, soldPrice, snapshot };
    });

    emitRoom(req, req.params.id, 'player:sold', {
      player: result.player,
      team: result.team,
      soldPrice: result.soldPrice,
      snapshot: result.snapshot,
    });
    emitRoom(req, req.params.id, 'team:update', {
      team: result.team,
      snapshot: result.snapshot,
    });

    res.json({ success: true, data: result.snapshot });
  })
);

// Mark current live player UNSOLD
router.post(
  '/:id/unsold',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const result = await withAuctionLock(req.params.id, async () => {
      const auction = await Auction.findById(req.params.id);
      if (auction.status !== 'live') {
        throw new AppError('Auction must be live to mark a player UNSOLD.', 400);
      }
      if (!auction.liveState?.currentPlayer) {
        throw new AppError('No player is currently live.', 400);
      }

      const player = await Player.findOneAndUpdate(
        { _id: auction.liveState.currentPlayer, auction: auction._id, status: 'live' },
        { $set: { status: 'unsold', soldTo: null, soldPrice: null } },
        { new: true }
      );
      if (!player) {
        throw new AppError('Current live player not found.', 404);
      }

      auction.liveState.currentPlayer = null;
      auction.liveState.pickedPlayer = null;
      auction.liveState.currentBid = 0;
      auction.liveState.leadingTeam = null;
      auction.liveState.timerEndsAt = null;
      await auction.save();

      const snapshot = await buildLiveStateSnapshot(auction._id);
      await logActivity(auction._id, 'player_unsold', `${player.name} marked UNSOLD`, {
        playerId: String(player._id),
      });
      return { player, snapshot };
    });

    emitRoom(req, req.params.id, 'player:unsold', {
      player: result.player,
      snapshot: result.snapshot,
    });

    res.json({ success: true, data: result.snapshot });
  })
);

// Start re-auction round for all unsold players
router.post(
  '/:id/reauction',
  ...organizerOnly,
  asyncHandler(async (req, res) => {
    const result = await withAuctionLock(req.params.id, async () => {
      const auction = await Auction.findById(req.params.id);
      if (!['live', 'paused'].includes(auction.status)) {
        throw new AppError('Re-auction round can only be triggered during an active auction.', 400);
      }
      if (auction.liveState?.currentPlayer) {
        throw new AppError('Finish the current live player before starting a re-auction round.', 400);
      }

      const updateRes = await Player.updateMany(
        { auction: auction._id, status: 'unsold' },
        { $set: { status: 'available' } }
      );

      if (!updateRes.modifiedCount) {
        throw new AppError('There are no unsold players to bring back.', 400);
      }

      auction.liveState.reauctionRound = (auction.liveState.reauctionRound || 0) + 1;
      auction.liveState.pickedPlayer = null;
      await auction.save();

      const snapshot = await buildLiveStateSnapshot(auction._id);
      await logActivity(
        auction._id,
        'auction_reauction',
        `Started re-auction round for ${updateRes.modifiedCount} unsold players`,
        { count: updateRes.modifiedCount }
      );
      return { count: updateRes.modifiedCount, snapshot };
    });

    emitRoom(req, req.params.id, 'auction:reauction', {
      count: result.count,
      snapshot: result.snapshot,
    });

    res.json({ success: true, data: result.snapshot });
  })
);

export default router;
