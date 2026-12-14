import express from 'express';
import { z } from 'zod';
import { Auction } from '../models/Auction.js';
import { Team } from '../models/Team.js';
import { Player, PLAYER_ROLES } from '../models/Player.js';
import { requireAuth, verifyAuctionOwnership } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { uploadImage, resolveUploadedImageUrl } from '../utils/upload.js';

const router = express.Router();

const playerSchema = z.object({
  name: z.string().trim().min(2, 'Player name must be at least 2 characters').max(100),
  role: z.enum(PLAYER_ROLES),
  battingStyle: z.string().trim().max(60).optional(),
  bowlingStyle: z.string().trim().max(60).optional(),
  age: z.number().int().min(10).max(70).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  tags: z.array(z.string().trim().max(30)).optional(),
  isOverseas: z.boolean().optional(),
  basePrice: z.number().min(0, 'Base price cannot be negative'),
  photo: z.string().trim().optional(),
  statsNote: z.string().trim().max(200).optional(),
});

const retainSchema = z.object({
  teamId: z.string().min(1, 'Team is required'),
  price: z.number().min(0, 'Retention price cannot be negative'),
});

function parsePlayerMultipart(body) {
  let tags = body.tags;
  if (typeof tags === 'string') {
    try {
      tags = JSON.parse(tags);
    } catch {
      tags = tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
    }
  }
  return {
    ...body,
    category: body.category === '' ? undefined : body.category,
    age: body.age !== undefined && body.age !== '' ? Number(body.age) : undefined,
    basePrice: body.basePrice !== undefined && body.basePrice !== '' ? Number(body.basePrice) : undefined,
    isOverseas:
      body.isOverseas === true || body.isOverseas === 'true'
        ? true
        : body.isOverseas === false || body.isOverseas === 'false'
        ? false
        : undefined,
    tags: Array.isArray(tags) ? tags : undefined,
  };
}

async function loadOwnedPlayer(playerId, userId) {
  const player = await Player.findById(playerId);
  if (!player) {
    throw new AppError('Player not found.', 404);
  }
  const auction = await Auction.findById(player.auction);
  if (!auction || auction.organizer.toString() !== userId.toString()) {
    throw new AppError('You do not have permission to manage this player.', 403);
  }
  return { player, auction };
}

// Public self-registration endpoint (no auth required)
router.post(
  '/public/:auctionId/self-register',
  uploadImage.single('photo'),
  asyncHandler(async (req, res) => {
    const auction = await Auction.findById(req.params.auctionId);
    if (!auction) {
      throw new AppError('Auction not found.', 404);
    }
    if (!auction.settings?.allowSelfRegistration) {
      throw new AppError('Self-registration is currently closed for this auction.', 403);
    }
    if (auction.status === 'completed') {
      throw new AppError('This auction has already completed.', 400);
    }

    const parsed = playerSchema.safeParse(parsePlayerMultipart(req.body));
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid registration data.', 400);
    }

    const data = parsed.data;
    const uploadedPhoto = await resolveUploadedImageUrl(req.file, 'soldout/players');

    const player = await Player.create({
      auction: auction._id,
      name: data.name,
      photo: uploadedPhoto || data.photo || '',
      role: data.role,
      battingStyle: data.battingStyle || 'Right-hand bat',
      bowlingStyle: data.bowlingStyle || 'None',
      age: data.age ?? 24,
      category: data.category || 'Local',
      tags: data.tags || [],
      isOverseas: data.isOverseas ?? false,
      basePrice: Math.max(data.basePrice, auction.settings?.minBasePrice || 0),
      status: 'pending',
      selfRegistered: true,
      statsNote: data.statsNote || '',
    });

    res.status(201).json({
      success: true,
      message: 'Registration submitted for organizer approval.',
      data: { player },
    });
  })
);

router.use(requireAuth);

// List players for an auction (with optional filters)
router.get(
  '/auction/:auctionId',
  verifyAuctionOwnership('auctionId'),
  asyncHandler(async (req, res) => {
    const { role, category, status, search } = req.query;
    const filter = { auction: req.auction._id };

    if (role && role !== 'all') filter.role = role;
    if (category && category !== 'all') filter.category = category;
    if (status && status !== 'all') filter.status = status;
    if (search) {
      filter.name = { $regex: String(search).trim(), $options: 'i' };
    }

    const players = await Player.find(filter)
      .populate('soldTo', 'name shortName color')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: { players } });
  })
);

// Add player manually
router.post(
  '/auction/:auctionId',
  verifyAuctionOwnership('auctionId'),
  uploadImage.single('photo'),
  asyncHandler(async (req, res) => {
    const parsed = playerSchema.safeParse(parsePlayerMultipart(req.body));
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid player data.', 400);
    }

    const data = parsed.data;
    const uploadedPhoto = await resolveUploadedImageUrl(req.file, 'soldout/players');

    const player = await Player.create({
      auction: req.auction._id,
      name: data.name,
      photo: uploadedPhoto || data.photo || '',
      role: data.role,
      battingStyle: data.battingStyle || 'Right-hand bat',
      bowlingStyle: data.bowlingStyle || 'None',
      age: data.age ?? 24,
      category: data.category || 'Set A',
      tags: data.tags || [],
      isOverseas: data.isOverseas ?? false,
      basePrice: data.basePrice,
      status: 'available',
      statsNote: data.statsNote || '',
    });

    res.status(201).json({ success: true, data: { player } });
  })
);

// Update player
router.put(
  '/:id',
  uploadImage.single('photo'),
  asyncHandler(async (req, res) => {
    const { player } = await loadOwnedPlayer(req.params.id, req.user._id);
    if (player.status === 'live') {
      throw new AppError('Cannot edit a player while they are currently live on the block.', 400);
    }

    const parsed = playerSchema.partial().safeParse(parsePlayerMultipart(req.body));
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid player update data.', 400);
    }

    const data = parsed.data;
    const uploadedPhoto = await resolveUploadedImageUrl(req.file, 'soldout/players');
    if (uploadedPhoto) {
      player.photo = uploadedPhoto;
    } else if (data.photo !== undefined) {
      player.photo = data.photo;
    }

    const editableFields = [
      'name',
      'role',
      'battingStyle',
      'bowlingStyle',
      'age',
      'category',
      'tags',
      'isOverseas',
      'basePrice',
      'statsNote',
    ];
    for (const field of editableFields) {
      if (data[field] !== undefined) {
        player[field] = data[field];
      }
    }

    await player.save();
    await player.populate('soldTo', 'name shortName color');
    res.json({ success: true, data: { player } });
  })
);

// Retain player to a team before auction starts
router.post(
  '/:id/retain',
  asyncHandler(async (req, res) => {
    const parsed = retainSchema.safeParse({
      teamId: req.body.teamId,
      price: Number(req.body.price),
    });
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid retention request.', 400);
    }

    const { player, auction } = await loadOwnedPlayer(req.params.id, req.user._id);
    if (!['draft', 'ready'].includes(auction.status)) {
      throw new AppError('Players can only be retained before the auction begins.', 400);
    }
    if (player.status !== 'available') {
      throw new AppError('Only available players can be retained.', 400);
    }

    const team = await Team.findOne({ _id: parsed.data.teamId, auction: auction._id }).populate(
      'players',
      'isOverseas'
    );
    if (!team) {
      throw new AppError('Selected team does not belong to this auction.', 404);
    }

    if (team.players.length >= auction.maxSquad) {
      throw new AppError(`${team.name} has already reached the max squad size (${auction.maxSquad}).`, 400);
    }

    if (player.isOverseas && auction.maxOverseas !== null && auction.maxOverseas !== undefined) {
      const overseasCount = team.players.filter((p) => p.isOverseas).length;
      if (overseasCount >= auction.maxOverseas) {
        throw new AppError(
          `${team.name} has reached the overseas/guest limit (${auction.maxOverseas}).`,
          400
        );
      }
    }

    const price = parsed.data.price;
    const minBase = auction.settings?.minBasePrice || 0;
    const slotsStillNeededAfter = Math.max(0, auction.minSquad - (team.players.length + 1));
    const reserveNeeded = slotsStillNeededAfter * minBase;

    if (team.purseRemaining < price) {
      throw new AppError(`${team.name} lacks enough purse remaining for this retention.`, 400);
    }
    if (team.purseRemaining - price < reserveNeeded) {
      throw new AppError(
        `${team.name} must reserve at least ${reserveNeeded} for ${slotsStillNeededAfter} remaining minimum squad slots.`,
        400
      );
    }

    // Atomic team purse deduction + squad push
    const updatedTeam = await Team.findOneAndUpdate(
      { _id: team._id, purseRemaining: { $gte: price + reserveNeeded } },
      {
        $inc: { purseRemaining: -price },
        $addToSet: { players: player._id },
      },
      { new: true }
    );

    if (!updatedTeam) {
      throw new AppError('Retention failed due to concurrent purse update. Please retry.', 409);
    }

    player.status = 'retained';
    player.soldTo = team._id;
    player.soldPrice = price;
    await player.save();
    await player.populate('soldTo', 'name shortName color');

    res.json({ success: true, data: { player, team: updatedTeam } });
  })
);

// Release a retained player before auction starts
router.post(
  '/:id/unretain',
  asyncHandler(async (req, res) => {
    const { player, auction } = await loadOwnedPlayer(req.params.id, req.user._id);
    if (!['draft', 'ready'].includes(auction.status)) {
      throw new AppError('Retentions can only be modified before the auction begins.', 400);
    }
    if (player.status !== 'retained' || !player.soldTo) {
      throw new AppError('Player is not currently retained.', 400);
    }

    const refund = player.soldPrice || 0;
    const team = await Team.findByIdAndUpdate(
      player.soldTo,
      {
        $inc: { purseRemaining: refund },
        $pull: { players: player._id },
      },
      { new: true }
    );

    player.status = 'available';
    player.soldTo = null;
    player.soldPrice = null;
    await player.save();

    res.json({ success: true, data: { player, team } });
  })
);

// Approve self-registered player
router.post(
  '/:id/approve',
  asyncHandler(async (req, res) => {
    const { player } = await loadOwnedPlayer(req.params.id, req.user._id);
    if (player.status !== 'pending') {
      throw new AppError('Only pending registrations can be approved.', 400);
    }
    player.status = 'available';
    await player.save();
    res.json({ success: true, data: { player } });
  })
);

// Reject self-registered player
router.post(
  '/:id/reject',
  asyncHandler(async (req, res) => {
    const { player } = await loadOwnedPlayer(req.params.id, req.user._id);
    if (player.status !== 'pending') {
      throw new AppError('Only pending registrations can be rejected.', 400);
    }
    await Player.deleteOne({ _id: player._id });
    res.json({ success: true, message: 'Registration rejected and removed.' });
  })
);

// Delete player
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const { player, auction } = await loadOwnedPlayer(req.params.id, req.user._id);
    if (player.status === 'live') {
      throw new AppError('Cannot delete a player currently live on the auction block.', 400);
    }
    if (player.status === 'sold' && auction.status !== 'draft') {
      throw new AppError('Cannot delete a sold player after the auction has started.', 400);
    }

    if (player.status === 'retained' && player.soldTo) {
      await Team.findByIdAndUpdate(player.soldTo, {
        $inc: { purseRemaining: player.soldPrice || 0 },
        $pull: { players: player._id },
      });
    }

    await Player.deleteOne({ _id: player._id });
    res.json({ success: true, message: 'Player deleted.' });
  })
);

export default router;
