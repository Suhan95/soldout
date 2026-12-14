import express from 'express';
import { z } from 'zod';
import { Auction } from '../models/Auction.js';
import { Team } from '../models/Team.js';
import { Player } from '../models/Player.js';
import { requireAuth, verifyAuctionOwnership } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { generateUniqueTeamKey } from '../utils/passKey.js';
import { uploadImage, resolveUploadedImageUrl } from '../utils/upload.js';

const router = express.Router();

const hexColorRegex = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

const teamSchema = z.object({
  name: z.string().trim().min(2, 'Team name must be at least 2 characters').max(80),
  shortName: z.string().trim().max(6).optional(),
  color: z
    .string()
    .trim()
    .regex(hexColorRegex, 'Color must be a valid hex code like #F5B301')
    .optional(),
  logo: z.string().trim().optional(),
});

router.use(requireAuth);

async function loadOwnedTeam(teamId, userId) {
  const team = await Team.findById(teamId);
  if (!team) {
    throw new AppError('Team not found.', 404);
  }
  const auction = await Auction.findById(team.auction);
  if (!auction || auction.organizer.toString() !== userId.toString()) {
    throw new AppError('You do not have permission to manage this team.', 403);
  }
  return { team, auction };
}

// List teams for an auction
router.get(
  '/auction/:auctionId',
  verifyAuctionOwnership('auctionId'),
  asyncHandler(async (req, res) => {
    const teams = await Team.find({ auction: req.auction._id })
      .populate('players', 'name role photo basePrice soldPrice status isOverseas category')
      .sort({ createdAt: 1 });

    res.json({ success: true, data: { teams } });
  })
);

// Add a team to an auction
router.post(
  '/auction/:auctionId',
  verifyAuctionOwnership('auctionId'),
  uploadImage.single('logo'),
  asyncHandler(async (req, res) => {
    const parsed = teamSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid team data.', 400);
    }

    const data = parsed.data;
    const uploadedLogo = await resolveUploadedImageUrl(req.file, 'soldout/teams');
    const passKey = await generateUniqueTeamKey(Team);
    const shortName =
      data.shortName ||
      data.name
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 4);

    const team = await Team.create({
      auction: req.auction._id,
      name: data.name,
      shortName,
      color: data.color || '#F5B301',
      logo: uploadedLogo || data.logo || '',
      passKey,
      purseRemaining: req.auction.purse,
    });

    res.status(201).json({ success: true, data: { team } });
  })
);

// Update a team
router.put(
  '/:id',
  uploadImage.single('logo'),
  asyncHandler(async (req, res) => {
    const { team } = await loadOwnedTeam(req.params.id, req.user._id);
    const parsed = teamSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid team update data.', 400);
    }

    const data = parsed.data;
    const uploadedLogo = await resolveUploadedImageUrl(req.file, 'soldout/teams');
    if (uploadedLogo) {
      team.logo = uploadedLogo;
    } else if (data.logo !== undefined) {
      team.logo = data.logo;
    }

    if (data.name !== undefined) team.name = data.name;
    if (data.shortName !== undefined) team.shortName = data.shortName.toUpperCase();
    if (data.color !== undefined) team.color = data.color;

    await team.save();
    res.json({ success: true, data: { team } });
  })
);

// Regenerate team pass key
router.post(
  '/:id/regenerate-key',
  asyncHandler(async (req, res) => {
    const { team } = await loadOwnedTeam(req.params.id, req.user._id);
    if (team.passKey) {
      team.revokedKeys = [...new Set([...(team.revokedKeys || []), team.passKey])].slice(-10);
    }
    team.passKey = await generateUniqueTeamKey(Team);
    team.keyRevoked = false;
    await team.save();
    res.json({ success: true, data: { team } });
  })
);

// Revoke team pass key
router.post(
  '/:id/revoke-key',
  asyncHandler(async (req, res) => {
    const { team } = await loadOwnedTeam(req.params.id, req.user._id);
    if (team.passKey) {
      team.revokedKeys = [...new Set([...(team.revokedKeys || []), team.passKey])].slice(-10);
    }
    team.passKey = null;
    team.keyRevoked = true;
    await team.save();
    res.json({ success: true, data: { team } });
  })
);

// Delete a team
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const { team, auction } = await loadOwnedTeam(req.params.id, req.user._id);
    if (auction.status === 'live') {
      throw new AppError('Cannot delete a team while the auction is live.', 400);
    }

    // Release any retained/sold players assigned to this team
    await Player.updateMany(
      { auction: auction._id, soldTo: team._id },
      { $set: { status: 'available', soldTo: null, soldPrice: null } }
    );

    await Team.deleteOne({ _id: team._id });
    res.json({ success: true, message: 'Team removed.' });
  })
);

export default router;
