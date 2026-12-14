import express from 'express';
import mongoose from 'mongoose';
import { Auction } from '../models/Auction.js';
import { Team } from '../models/Team.js';
import { Player } from '../models/Player.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { toPublicAuctionDto, toPublicTeamDto, toPublicPlayerDto } from '../utils/publicDto.js';
import { generateSquadsPdfBuffer, generateSquadsExcelBuffer } from '../utils/exports.js';

const router = express.Router();

function validateObjectId(id, label = 'auction') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label} ID.`, 400);
  }
}

async function loadPublicAuctionData(auctionId) {
  validateObjectId(auctionId, 'auction');

  const auction = await Auction.findById(auctionId)
    .select('name date logo status purse minSquad maxSquad maxOverseas settings announcement peakViewers createdAt')
    .lean();

  if (!auction) {
    throw new AppError('Auction not found.', 404);
  }

  const [teamsRaw, playersRaw] = await Promise.all([
    Team.find({ auction: auction._id })
      .select('name shortName logo color purseRemaining players ownerName captainName ownerPhoto captainPhoto joinStatus')
      .populate(
        'players',
        'name photo role battingStyle bowlingStyle age category tags isOverseas basePrice status soldPrice'
      )
      .sort({ createdAt: 1 })
      .lean(),
    Player.find({ auction: auction._id, status: { $ne: 'pending' } })
      .select(
        'name photo role battingStyle bowlingStyle age category tags isOverseas basePrice status soldTo soldPrice updatedAt'
      )
      .populate('soldTo', 'name shortName color logo ownerName captainName')
      .sort({ createdAt: 1 })
      .lean(),
  ]);

  const auctionDto = toPublicAuctionDto(auction);
  const teams = teamsRaw.map((t) => toPublicTeamDto(t, auction));
  const players = playersRaw.map(toPublicPlayerDto);

  const soldPlayers = players
    .filter((p) => p.status === 'sold')
    .sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0));
  const retainedPlayers = players
    .filter((p) => p.status === 'retained')
    .sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0));
  const unsoldPlayers = players.filter((p) => p.status === 'unsold');
  const availablePlayers = players.filter((p) => p.status === 'available');

  const allAcquired = [...soldPlayers, ...retainedPlayers].sort(
    (a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0)
  );
  const mostExpensivePlayer = soldPlayers[0] || allAcquired[0] || null;

  // Best-Value Buy: lowest soldPrice/basePrice ratio among sold players (breaking ties by higher soldPrice)
  const bestValueCandidates = soldPlayers.filter((p) => (p.soldPrice ?? 0) > 0);
  const bestValueBuy =
    bestValueCandidates.length > 0
      ? [...bestValueCandidates].sort((a, b) => {
          const multA = a.basePrice > 0 ? a.soldPrice / a.basePrice : a.soldPrice;
          const multB = b.basePrice > 0 ? b.soldPrice / b.basePrice : b.soldPrice;
          if (multA !== multB) return multA - multB;
          return (b.soldPrice || 0) - (a.soldPrice || 0);
        })[0]
      : null;

  // Biggest-Spending Team
  const biggestSpendingTeam =
    teams.length > 0
      ? [...teams].sort((a, b) => (b.purseSpent || 0) - (a.purseSpent || 0))[0]
      : null;

  const totalSpent = teams.reduce((sum, t) => sum + (t.purseSpent || 0), 0);

  const summaryStats = {
    totalPlayers: players.length,
    totalPlayersSold: soldPlayers.length,
    retainedCount: retainedPlayers.length,
    unsoldCount: unsoldPlayers.length,
    remainingCount: availablePlayers.length,
    totalSpent,
    mostExpensivePlayer,
    bestValueBuy,
    biggestSpendingTeam,
    peakViewers: Number(auction.peakViewers || 0),
  };

  return {
    auctionDto,
    teams,
    players,
    soldPlayers,
    retainedPlayers,
    unsoldPlayers,
    availablePlayers,
    summaryStats,
  };
}

// List public/listed auctions (for /public or /live directory)
router.get(
  '/auctions',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const filter = { 'settings.isPublic': true };

    if (q) {
      if (mongoose.Types.ObjectId.isValid(q)) {
        filter.$or = [{ _id: q }, { name: { $regex: q, $options: 'i' } }];
      } else {
        filter.name = { $regex: q, $options: 'i' };
      }
    }

    const auctionsRaw = await Auction.find(filter)
      .select('name date logo status purse minSquad maxSquad settings.isPublic createdAt')
      .sort({ date: 1, createdAt: -1 })
      .lean();

    const auctionIds = auctionsRaw.map((a) => a._id);
    const [teamCounts, playerCounts] = await Promise.all([
      Team.aggregate([
        { $match: { auction: { $in: auctionIds } } },
        { $group: { _id: '$auction', count: { $sum: 1 } } },
      ]),
      Player.aggregate([
        { $match: { auction: { $in: auctionIds }, status: { $ne: 'pending' } } },
        { $group: { _id: '$auction', count: { $sum: 1 } } },
      ]),
    ]);

    const teamMap = new Map(teamCounts.map((t) => [String(t._id), t.count]));
    const playerMap = new Map(playerCounts.map((p) => [String(p._id), p.count]));

    const auctions = auctionsRaw.map((a) => ({
      ...toPublicAuctionDto(a),
      teamCount: teamMap.get(String(a._id)) || 0,
      playerCount: playerMap.get(String(a._id)) || 0,
    }));

    const live = auctions.filter((a) => a.status === 'live' || a.status === 'paused');
    const upcoming = auctions.filter((a) => a.status === 'draft' || a.status === 'ready');
    const completed = auctions.filter((a) => a.status === 'completed');

    res.json({
      success: true,
      data: {
        auctions,
        live,
        upcoming,
        completed,
      },
    });
  })
);

// Resolve a pasted URL, auction ID, or public auction name/code
router.get(
  '/auctions/resolve',
  asyncHandler(async (req, res) => {
    const rawInput = String(req.query.q || '').trim();
    if (!rawInput) {
      throw new AppError('Please enter an auction link, ID, or name.', 400);
    }

    // Extract /auction/:id from pasted URL if present
    const urlMatch = rawInput.match(/\/auction\/([a-fA-F0-9]{24})/);
    const candidateId = urlMatch ? urlMatch[1] : rawInput;

    let auction = null;
    if (mongoose.Types.ObjectId.isValid(candidateId)) {
      auction = await Auction.findById(candidateId)
        .select('name date logo status purse minSquad maxSquad settings.isPublic createdAt')
        .lean();
    }

    if (!auction) {
      auction = await Auction.findOne({
        'settings.isPublic': true,
        name: { $regex: `^${rawInput.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
      })
        .select('name date logo status purse minSquad maxSquad settings.isPublic createdAt')
        .lean();
    }

    if (!auction) {
      throw new AppError('No matching auction found. Check the link or ID and try again.', 404);
    }

    res.json({
      success: true,
      data: { auction: toPublicAuctionDto(auction) },
    });
  })
);

// Public read-only teams with populated players
router.get(
  '/auctions/:id/teams',
  asyncHandler(async (req, res) => {
    const { auctionDto, teams } = await loadPublicAuctionData(req.params.id);
    res.json({
      success: true,
      data: {
        auction: auctionDto,
        teams,
      },
    });
  })
);

// Public read-only summary (highlights, progress, sold/unsold/remaining lists, teams)
router.get(
  '/auctions/:id/summary',
  asyncHandler(async (req, res) => {
    const {
      auctionDto,
      teams,
      soldPlayers,
      retainedPlayers,
      unsoldPlayers,
      availablePlayers,
      summaryStats,
    } = await loadPublicAuctionData(req.params.id);

    const categorySet = new Set();
    [...soldPlayers, ...retainedPlayers, ...unsoldPlayers, ...availablePlayers].forEach((p) => {
      if (p.category) categorySet.add(p.category);
    });

    res.json({
      success: true,
      data: {
        auction: auctionDto,
        highlights: summaryStats,
        teams,
        soldPlayers,
        retainedPlayers,
        unsoldPlayers,
        availablePlayers,
        categories: Array.from(categorySet),
      },
    });
  })
);

// Public PDF export (only allowed once completed)
router.get(
  '/auctions/:id/export/pdf',
  asyncHandler(async (req, res) => {
    const { auctionDto, teams, summaryStats } = await loadPublicAuctionData(req.params.id);

    if (auctionDto.status !== 'completed') {
      throw new AppError(
        'PDF squad export is only available after the auction is completed.',
        400
      );
    }

    const teamParam = req.query.team ? String(req.query.team) : null;
    let targetTeam = null;
    if (teamParam) {
      validateObjectId(teamParam, 'team');
      targetTeam = teams.find((t) => String(t._id) === teamParam);
      if (!targetTeam) {
        throw new AppError('Requested team was not found in this auction.', 404);
      }
    }

    const buffer = await generateSquadsPdfBuffer({
      auction: auctionDto,
      teams,
      summaryStats,
      targetTeam,
    });

    const slug = (targetTeam ? `${auctionDto.name}-${targetTeam.name}` : `${auctionDto.name}-squads`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${slug || 'squads'}.pdf"`);
    res.send(buffer);
  })
);

// Public Excel (.xlsx) export (only allowed once completed)
router.get(
  '/auctions/:id/export/excel',
  asyncHandler(async (req, res) => {
    const { auctionDto, teams, summaryStats } = await loadPublicAuctionData(req.params.id);

    if (auctionDto.status !== 'completed') {
      throw new AppError(
        'Excel squad export is only available after the auction is completed.',
        400
      );
    }

    const buffer = await generateSquadsExcelBuffer({
      auction: auctionDto,
      teams,
      summaryStats,
    });

    const slug = `${auctionDto.name}-squads`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${slug || 'squads'}.xlsx"`);
    res.send(Buffer.from(buffer));
  })
);

export default router;
