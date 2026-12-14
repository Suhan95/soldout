import express from 'express';
import { z } from 'zod';
import { Auction } from '../models/Auction.js';
import { Team } from '../models/Team.js';
import { Player } from '../models/Player.js';
import { Bid } from '../models/Bid.js';
import { JoinRequest } from '../models/JoinRequest.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { requireAuth, verifyAuctionOwnership } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { generateUniqueAuctionKey } from '../utils/passKey.js';
import { uploadImage, resolveUploadedImageUrl } from '../utils/upload.js';
import { logActivity } from '../utils/activityLogger.js';

const router = express.Router();

const incrementRuleSchema = z.object({
  upTo: z.number().min(0).nullable(),
  increment: z.number().min(1),
});

const settingsSchema = z.object({
  timerEnabled: z.boolean().optional(),
  timerSeconds: z.number().min(5).max(300).optional(),
  showOtherTeamPurses: z.boolean().optional(),
  allowSelfRegistration: z.boolean().optional(),
  minBasePrice: z.number().min(0).optional(),
  isPublic: z.boolean().optional(),
  allowOwnerTeamLogo: z.boolean().optional(),
  allowCoOwnerDevice: z.boolean().optional(),
  autoApproveOwners: z.boolean().optional(),
  allowOwnerJoin: z.boolean().optional(),
  showViewerCountPublicly: z.boolean().optional(),
  allowReactions: z.boolean().optional(),
});

const auctionBodySchema = z.object({
  name: z.string().trim().min(2, 'Auction name must be at least 2 characters').max(120),
  date: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Valid auction date is required'),
  logo: z.string().trim().optional(),
  purse: z.number().min(1000, 'Purse must be at least 1,000'),
  minSquad: z.number().int().min(1).max(30),
  maxSquad: z.number().int().min(1).max(40),
  maxOverseas: z.number().int().min(0).max(25).nullable().optional(),
  incrementRules: z.array(incrementRuleSchema).min(1, 'At least one bid increment rule is required'),
  settings: settingsSchema.optional(),
});

function parseMultipartAuctionBody(body) {
  const parseMaybeJson = (val, fallback) => {
    if (val === undefined) return fallback;
    if (typeof val !== 'string') return val;
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  };

  return {
    ...body,
    purse: body.purse !== undefined ? Number(body.purse) : undefined,
    minSquad: body.minSquad !== undefined ? Number(body.minSquad) : undefined,
    maxSquad: body.maxSquad !== undefined ? Number(body.maxSquad) : undefined,
    maxOverseas:
      body.maxOverseas === '' || body.maxOverseas === 'null' || body.maxOverseas === undefined
        ? null
        : Number(body.maxOverseas),
    incrementRules: parseMaybeJson(body.incrementRules, body.incrementRules),
    settings: parseMaybeJson(body.settings, body.settings),
  };
}

function normalizeIncrementRules(rules) {
  const finite = rules
    .filter((r) => r.upTo !== null && r.upTo !== undefined)
    .sort((a, b) => a.upTo - b.upTo);
  const catchAll = rules.filter((r) => r.upTo === null || r.upTo === undefined);
  return [...finite, ...catchAll.slice(0, 1)];
}

// Public safe summary for self-registration page
router.get(
  '/public/:id',
  asyncHandler(async (req, res) => {
    const auction = await Auction.findById(req.params.id).select(
      'name date logo status purse minSquad maxSquad settings.allowSelfRegistration settings.minBasePrice'
    );
    if (!auction) {
      throw new AppError('Auction not found.', 404);
    }
    res.json({ success: true, data: { auction } });
  })
);

// List organizer's auctions
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const auctions = await Auction.find({ organizer: req.user._id }).sort({ createdAt: -1 }).lean();
    const auctionIds = auctions.map((a) => a._id);

    const [teamCounts, playerCounts] = await Promise.all([
      Team.aggregate([
        { $match: { auction: { $in: auctionIds } } },
        { $group: { _id: '$auction', count: { $sum: 1 } } },
      ]),
      Player.aggregate([
        { $match: { auction: { $in: auctionIds } } },
        {
          $group: {
            _id: { auction: '$auction', status: '$status' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const teamMap = new Map(teamCounts.map((t) => [t._id.toString(), t.count]));
    const playerMap = new Map();
    for (const row of playerCounts) {
      const id = row._id.auction.toString();
      if (!playerMap.has(id)) {
        playerMap.set(id, { total: 0, available: 0, sold: 0, unsold: 0, retained: 0, pending: 0 });
      }
      const entry = playerMap.get(id);
      entry[row._id.status] = (entry[row._id.status] || 0) + row.count;
      if (row._id.status !== 'pending') {
        entry.total += row.count;
      }
    }

    const enriched = auctions.map((auction) => {
      const id = auction._id.toString();
      return {
        ...auction,
        teamCount: teamMap.get(id) || 0,
        playerStats: playerMap.get(id) || {
          total: 0,
          available: 0,
          sold: 0,
          unsold: 0,
          retained: 0,
          pending: 0,
        },
      };
    });

    res.json({ success: true, data: { auctions: enriched } });
  })
);

// Create auction
router.post(
  '/',
  requireAuth,
  uploadImage.single('logo'),
  asyncHandler(async (req, res) => {
    const raw = parseMultipartAuctionBody(req.body);
    const parsed = auctionBodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid auction data.', 400);
    }

    const data = parsed.data;
    if (data.minSquad > data.maxSquad) {
      throw new AppError('Minimum squad size cannot exceed maximum squad size.', 400);
    }

    const uploadedLogo = await resolveUploadedImageUrl(req.file, 'soldout/auctions');
    const passKey = await generateUniqueAuctionKey(Auction);

    const auction = await Auction.create({
      organizer: req.user._id,
      name: data.name,
      date: new Date(data.date),
      logo: uploadedLogo || data.logo || '',
      purse: data.purse,
      minSquad: data.minSquad,
      maxSquad: data.maxSquad,
      maxOverseas: data.maxOverseas ?? null,
      incrementRules: normalizeIncrementRules(data.incrementRules),
      passKey,
      settings: {
        timerEnabled: data.settings?.timerEnabled ?? false,
        timerSeconds: data.settings?.timerSeconds ?? 30,
        showOtherTeamPurses: data.settings?.showOtherTeamPurses ?? true,
        allowSelfRegistration: data.settings?.allowSelfRegistration ?? true,
        minBasePrice: data.settings?.minBasePrice ?? 1000,
        isPublic: data.settings?.isPublic ?? false,
        allowOwnerTeamLogo: data.settings?.allowOwnerTeamLogo ?? false,
        allowCoOwnerDevice: data.settings?.allowCoOwnerDevice ?? false,
        autoApproveOwners: data.settings?.autoApproveOwners ?? false,
        allowOwnerJoin: data.settings?.allowOwnerJoin ?? true,
        showViewerCountPublicly: data.settings?.showViewerCountPublicly ?? false,
        allowReactions: data.settings?.allowReactions ?? true,
      },
    });

    res.status(201).json({ success: true, data: { auction } });
  })
);

// Get single auction
router.get(
  '/:id',
  requireAuth,
  verifyAuctionOwnership('id'),
  asyncHandler(async (req, res) => {
    const [teamCount, playerStatsRaw] = await Promise.all([
      Team.countDocuments({ auction: req.auction._id }),
      Player.aggregate([
        { $match: { auction: req.auction._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const playerStats = { total: 0, available: 0, live: 0, sold: 0, unsold: 0, retained: 0, pending: 0 };
    for (const row of playerStatsRaw) {
      playerStats[row._id] = row.count;
      if (row._id !== 'pending') {
        playerStats.total += row.count;
      }
    }

    res.json({
      success: true,
      data: {
        auction: req.auction,
        teamCount,
        playerStats,
      },
    });
  })
);

// Update auction
router.put(
  '/:id',
  requireAuth,
  verifyAuctionOwnership('id'),
  uploadImage.single('logo'),
  asyncHandler(async (req, res) => {
    const raw = parseMultipartAuctionBody(req.body);
    const partialSchema = auctionBodySchema.partial();
    const parsed = partialSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid auction update data.', 400);
    }

    const data = parsed.data;
    const auction = req.auction;
    const isRulesLocked = !['draft', 'ready'].includes(auction.status);

    if (
      isRulesLocked &&
      (data.purse !== undefined ||
        data.minSquad !== undefined ||
        data.maxSquad !== undefined ||
        data.maxOverseas !== undefined ||
        data.incrementRules !== undefined)
    ) {
      throw new AppError(
        'Auction setup rules (purse, squad sizes, overseas limit, and increment rules) are locked once the auction starts.',
        400
      );
    }

    const nextMin = data.minSquad ?? auction.minSquad;
    const nextMax = data.maxSquad ?? auction.maxSquad;
    if (nextMin > nextMax) {
      throw new AppError('Minimum squad size cannot exceed maximum squad size.', 400);
    }

    if (data.purse !== undefined && data.purse !== auction.purse) {
      if (!['draft', 'ready'].includes(auction.status)) {
        throw new AppError('Team purse cannot be changed once the auction has started.', 400);
      }
      const teams = await Team.find({ auction: auction._id });
      const retainedPlayers = await Player.find({
        auction: auction._id,
        status: 'retained',
      });
      const spendByTeam = new Map();
      for (const p of retainedPlayers) {
        if (p.soldTo) {
          const tid = p.soldTo.toString();
          spendByTeam.set(tid, (spendByTeam.get(tid) || 0) + (p.soldPrice || 0));
        }
      }
      for (const team of teams) {
        const spent = spendByTeam.get(team._id.toString()) || 0;
        if (spent > data.purse) {
          throw new AppError(
            `Cannot lower purse below retained player spend (${spent}) for team ${team.name}.`,
            400
          );
        }
      }
      await Promise.all(
        teams.map((team) => {
          const spent = spendByTeam.get(team._id.toString()) || 0;
          team.purseRemaining = data.purse - spent;
          return team.save();
        })
      );
      auction.purse = data.purse;
    }

    const uploadedLogo = await resolveUploadedImageUrl(req.file, 'soldout/auctions');
    if (uploadedLogo) {
      auction.logo = uploadedLogo;
    } else if (data.logo !== undefined) {
      auction.logo = data.logo;
    }

    if (data.name !== undefined) auction.name = data.name;
    if (data.date !== undefined) auction.date = new Date(data.date);
    auction.minSquad = nextMin;
    auction.maxSquad = nextMax;
    if (data.maxOverseas !== undefined) auction.maxOverseas = data.maxOverseas;
    if (data.incrementRules !== undefined) {
      auction.incrementRules = normalizeIncrementRules(data.incrementRules);
    }
    if (data.settings !== undefined) {
      auction.settings = {
        ...auction.settings.toObject(),
        ...data.settings,
      };
    }

    await auction.save();
    res.json({ success: true, data: { auction } });
  })
);

// Regenerate auction-level pass key
router.post(
  '/:id/regenerate-key',
  requireAuth,
  verifyAuctionOwnership('id'),
  asyncHandler(async (req, res) => {
    req.auction.passKey = await generateUniqueAuctionKey(Auction);
    await req.auction.save();
    res.json({ success: true, data: { passKey: req.auction.passKey, auction: req.auction } });
  })
);

// Toggle visibility of other teams' purses
router.patch(
  '/:id/toggle-purses',
  requireAuth,
  verifyAuctionOwnership('id'),
  asyncHandler(async (req, res) => {
    req.auction.settings.showOtherTeamPurses = !req.auction.settings.showOtherTeamPurses;
    await req.auction.save();
    const io = req.app.get('io');
    if (io) {
      io.to(`auction:${req.auction._id}`).emit('settings:updated', {
        showOtherTeamPurses: req.auction.settings.showOtherTeamPurses,
      });
    }
    res.json({
      success: true,
      data: {
        showOtherTeamPurses: req.auction.settings.showOtherTeamPurses,
        auction: req.auction,
      },
    });
  })
);

// Toggle public directory listing for the auction
router.patch(
  '/:id/toggle-public',
  requireAuth,
  verifyAuctionOwnership('id'),
  asyncHandler(async (req, res) => {
    req.auction.settings.isPublic = !req.auction.settings.isPublic;
    await req.auction.save();
    res.json({
      success: true,
      data: {
        isPublic: req.auction.settings.isPublic,
        auction: req.auction,
      },
    });
  })
);

// Broadcast or clear organizer announcement
router.post(
  '/:id/announcement',
  requireAuth,
  verifyAuctionOwnership('id'),
  asyncHandler(async (req, res) => {
    const message = String(req.body?.message || '').trim().slice(0, 300);
    req.auction.announcement = {
      message,
      updatedAt: message ? new Date() : null,
    };
    await req.auction.save();

    await logActivity(
      req.auction._id,
      'announcement',
      message ? `Announcement broadcast: "${message}"` : 'Announcement cleared',
      { message }
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`auction:${req.auction._id}`).emit('announcement:update', {
        announcement: req.auction.announcement,
      });
    }

    res.json({ success: true, data: { announcement: req.auction.announcement } });
  })
);

// Organizer Activity Log (JSON)
router.get(
  '/:id/activity-log',
  requireAuth,
  verifyAuctionOwnership('id'),
  asyncHandler(async (req, res) => {
    const limit = Math.min(300, Math.max(20, Number(req.query.limit) || 150));
    const logs = await ActivityLog.find({ auction: req.auction._id })
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();
    res.json({ success: true, data: { logs } });
  })
);

// Organizer Activity Log (CSV export)
router.get(
  '/:id/activity-log/csv',
  requireAuth,
  verifyAuctionOwnership('id'),
  asyncHandler(async (req, res) => {
    const logs = await ActivityLog.find({ auction: req.auction._id })
      .sort({ timestamp: 1 })
      .lean();

    const escapeCsv = (val) => {
      const str = String(val ?? '');
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const header = 'Timestamp,Type,Message\n';
    const rows = logs
      .map((l) => `${escapeCsv(new Date(l.timestamp).toISOString())},${escapeCsv(l.type)},${escapeCsv(l.message)}`)
      .join('\n');

    const slug = req.auction.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${slug || 'auction'}-activity-log.csv"`);
    res.send(`${header}${rows}\n`);
  })
);

// Delete auction
router.delete(
  '/:id',
  requireAuth,
  verifyAuctionOwnership('id'),
  asyncHandler(async (req, res) => {
    const auctionId = req.auction._id;
    await Promise.all([
      Bid.deleteMany({ auction: auctionId }),
      Player.deleteMany({ auction: auctionId }),
      Team.deleteMany({ auction: auctionId }),
      JoinRequest.deleteMany({ auction: auctionId }),
      ActivityLog.deleteMany({ auction: auctionId }),
      Auction.deleteOne({ _id: auctionId }),
    ]);

    res.json({ success: true, message: 'Auction and all associated data deleted.' });
  })
);

export default router;
