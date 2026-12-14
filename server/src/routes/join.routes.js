import crypto from 'crypto';
import express from 'express';
import { z } from 'zod';
import { Auction } from '../models/Auction.js';
import { Team } from '../models/Team.js';
import { JoinRequest } from '../models/JoinRequest.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { uploadImage, resolveUploadedImageUrl } from '../utils/upload.js';
import { signOwnerToken } from '../middleware/auth.js';
import { logActivity } from '../utils/activityLogger.js';

const router = express.Router();

const validateSchema = z.object({
  passKey: z.string().trim().min(3, 'Please enter a valid pass key').toUpperCase(),
});

const submitSchema = z.object({
  passKey: z.string().trim().min(3, 'Pass key is required').toUpperCase(),
  teamId: z.string().trim().optional(),
  ownerName: z.string().trim().min(2, 'Owner / Manager name is required').max(80),
  captainName: z.string().trim().min(2, 'Captain name is required').max(80),
  ownerPhone: z.string().trim().max(30).optional().default(''),
  existingRequestId: z.string().trim().optional(),
});

function toSafeAuctionForJoin(auction) {
  return {
    _id: auction._id,
    name: auction.name,
    date: auction.date,
    logo: auction.logo || '',
    status: auction.status,
    purse: auction.purse,
    minSquad: auction.minSquad,
    maxSquad: auction.maxSquad,
    settings: {
      allowOwnerTeamLogo: Boolean(auction.settings?.allowOwnerTeamLogo),
      allowCoOwnerDevice: Boolean(auction.settings?.allowCoOwnerDevice),
      autoApproveOwners: Boolean(auction.settings?.autoApproveOwners),
      allowOwnerJoin: auction.settings?.allowOwnerJoin !== false,
    },
  };
}

function toSafeTeamForJoin(team) {
  return {
    _id: team._id,
    name: team.name,
    shortName: team.shortName || '',
    color: team.color || '#F5B301',
    logo: team.logo || '',
    purseRemaining: team.purseRemaining,
    claimed: Boolean(team.claimed),
    joinStatus: team.joinStatus || 'not_joined',
    ownerName: team.ownerName || '',
    captainName: team.captainName || '',
    ownerPhoto: team.ownerPhoto || '',
    captainPhoto: team.captainPhoto || '',
    keyRevoked: Boolean(team.keyRevoked),
  };
}

function assertAuctionOpenForJoining(auction) {
  if (auction.status === 'completed') {
    throw new AppError(
      'This auction has already completed and is no longer accepting team owners.',
      400
    );
  }
  if (auction.settings?.allowOwnerJoin === false) {
    throw new AppError('This auction is currently not open for owner joining.', 403);
  }
}

async function resolveKeyAndTeam(passKey, teamId) {
  // 1. Active team key
  const matchedTeam = await Team.findOne({ passKey });
  if (matchedTeam) {
    if (matchedTeam.keyRevoked) {
      throw new AppError(
        'This pass key has been revoked by the organizer. Please ask for a new invite link.',
        403
      );
    }
    const auction = await Auction.findById(matchedTeam.auction);
    if (!auction) throw new AppError('Auction for this pass key no longer exists.', 404);
    assertAuctionOpenForJoining(auction);
    return { auction, team: matchedTeam, keyType: 'team' };
  }

  // 2. Previously revoked or regenerated team key
  const revokedMatch = await Team.findOne({ revokedKeys: passKey });
  if (revokedMatch) {
    throw new AppError(
      'This pass key has been revoked or replaced by the organizer. Please ask for your updated invite link.',
      403
    );
  }

  // 3. Auction-level pass key
  const matchedAuction = await Auction.findOne({ passKey });
  if (matchedAuction) {
    assertAuctionOpenForJoining(matchedAuction);
    if (!teamId) {
      return { auction: matchedAuction, team: null, keyType: 'auction' };
    }
    const chosenTeam = await Team.findOne({
      _id: teamId,
      auction: matchedAuction._id,
    });
    if (!chosenTeam) {
      throw new AppError('Selected team does not belong to this auction.', 400);
    }
    if (chosenTeam.keyRevoked) {
      throw new AppError('This team’s access key has been revoked by the organizer.', 403);
    }
    return { auction: matchedAuction, team: chosenTeam, keyType: 'auction' };
  }

  throw new AppError('Invalid pass key. Please double-check with your organizer.', 404);
}

// Step 1: Validate pass key (preview auction & team, no claim yet)
router.post(
  '/validate',
  asyncHandler(async (req, res) => {
    const parsed = validateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid pass key.', 400);
    }

    const { auction, team, keyType } = await resolveKeyAndTeam(parsed.data.passKey, null);

    if (keyType === 'team' && team) {
      return res.json({
        success: true,
        data: {
          mode: 'details_form',
          auction: toSafeAuctionForJoin(auction),
          team: toSafeTeamForJoin(team),
        },
      });
    }

    const teams = await Team.find({ auction: auction._id }).sort({ createdAt: 1 });
    return res.json({
      success: true,
      data: {
        mode: 'select_team',
        auction: toSafeAuctionForJoin(auction),
        teams: teams.map(toSafeTeamForJoin),
      },
    });
  })
);

// Step 2: Submit Owner & Captain details (/request and /submit alias)
const handleJoinSubmit = asyncHandler(async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues[0]?.message || 'Please complete all required fields.', 400);
  }

  const { passKey, teamId, ownerName, captainName, ownerPhone, existingRequestId } = parsed.data;
  const { auction, team } = await resolveKeyAndTeam(passKey, teamId);

  if (!team) {
    throw new AppError('Please choose a team before submitting.', 400);
  }

  const files = req.files || {};
  const ownerPhotoFile = files.ownerPhoto?.[0] || null;
  const captainPhotoFile = files.captainPhoto?.[0] || null;
  const logoFile = files.logo?.[0] || null;

  const [ownerPhotoUrl, captainPhotoUrl, teamLogoUrl] = await Promise.all([
    resolveUploadedImageUrl(ownerPhotoFile, 'soldout/owners'),
    resolveUploadedImageUrl(captainPhotoFile, 'soldout/captains'),
    auction.settings?.allowOwnerTeamLogo && logoFile
      ? resolveUploadedImageUrl(logoFile, 'soldout/teams')
      : Promise.resolve(null),
  ]);

  const requestId = crypto.randomUUID();
  const isAlreadyApproved = team.joinStatus === 'approved' && team.claimed;
  const shouldAutoApprove =
    Boolean(auction.settings?.autoApproveOwners) &&
    (!isAlreadyApproved || Boolean(auction.settings?.allowCoOwnerDevice));

  if (shouldAutoApprove) {
    team.ownerName = ownerName;
    team.captainName = captainName;
    team.ownerPhone = ownerPhone;
    if (ownerPhotoUrl) team.ownerPhoto = ownerPhotoUrl;
    if (captainPhotoUrl) team.captainPhoto = captainPhotoUrl;
    if (teamLogoUrl) team.logo = teamLogoUrl;
    team.joinStatus = 'approved';
    team.claimed = true;
    team.rejectionReason = '';
    await team.save();

    const reqDoc = await JoinRequest.create({
      auction: auction._id,
      team: team._id,
      requestId,
      ownerName,
      captainName,
      ownerPhone,
      ownerPhoto: ownerPhotoUrl || team.ownerPhoto || '',
      captainPhoto: captainPhotoUrl || team.captainPhoto || '',
      teamLogo: teamLogoUrl || '',
      status: 'approved',
      tokenVersion: team.ownerTokenVersion || 1,
    });

    const ownerToken = signOwnerToken({
      auctionId: auction._id,
      teamId: team._id,
      requestId: reqDoc.requestId,
      version: team.ownerTokenVersion || 1,
    });

    await logActivity(
      auction._id,
      'owner_approved',
      `${ownerName} (Captain: ${captainName}) auto-joined ${team.name}`,
      { teamId: String(team._id), teamName: team.name, ownerName, captainName }
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`auction:${auction._id}`).emit('team:update', {
        teamId: String(team._id),
      });
      io.to(`organizer:${auction._id}`).emit('owner:approved', {
        requestId: reqDoc.requestId,
        teamId: String(team._id),
        teamName: team.name,
        autoApproved: true,
      });
    }

    return res.status(201).json({
      success: true,
      data: {
        status: 'approved',
        requestId: reqDoc.requestId,
        ownerToken,
        auction: toSafeAuctionForJoin(auction),
        team: toSafeTeamForJoin(team),
      },
    });
  }

  let prevPhotoOwner = '';
  let prevPhotoCaptain = '';
  if (existingRequestId) {
    const oldReq = await JoinRequest.findOne({ requestId: existingRequestId, team: team._id });
    if (oldReq) {
      prevPhotoOwner = oldReq.ownerPhoto || '';
      prevPhotoCaptain = oldReq.captainPhoto || '';
    }
  }

  const reqDoc = await JoinRequest.create({
    auction: auction._id,
    team: team._id,
    requestId,
    ownerName,
    captainName,
    ownerPhone,
    ownerPhoto: ownerPhotoUrl || prevPhotoOwner,
    captainPhoto: captainPhotoUrl || prevPhotoCaptain,
    teamLogo: teamLogoUrl || '',
    status: 'pending',
    tokenVersion: team.ownerTokenVersion || 1,
  });

  if (!isAlreadyApproved) {
    team.ownerName = ownerName;
    team.captainName = captainName;
    team.ownerPhone = ownerPhone;
    if (ownerPhotoUrl) team.ownerPhoto = ownerPhotoUrl;
    if (captainPhotoUrl) team.captainPhoto = captainPhotoUrl;
    team.joinStatus = 'pending';
    team.rejectionReason = '';
    await team.save();
  }

  await logActivity(
    auction._id,
    'join_request',
    `New owner join request for ${team.name} from ${ownerName} (Captain: ${captainName})`,
    {
      teamId: String(team._id),
      teamName: team.name,
      ownerName,
      captainName,
      isSecondDevice: isAlreadyApproved,
    }
  );

  const io = req.app.get('io');
  if (io) {
    io.to(`organizer:${auction._id}`).emit('owner:join_request', {
      request: {
        _id: reqDoc._id,
        requestId: reqDoc.requestId,
        status: reqDoc.status,
        ownerName: reqDoc.ownerName,
        captainName: reqDoc.captainName,
        ownerPhone: reqDoc.ownerPhone,
        ownerPhoto: reqDoc.ownerPhoto,
        captainPhoto: reqDoc.captainPhoto,
        teamLogo: reqDoc.teamLogo,
        createdAt: reqDoc.createdAt,
        isSecondDevice: isAlreadyApproved,
        team: {
          _id: team._id,
          name: team.name,
          shortName: team.shortName,
          color: team.color,
          logo: team.logo,
        },
      },
    });
  }

  res.status(201).json({
    success: true,
    data: {
      status: 'pending',
      requestId: reqDoc.requestId,
      isSecondDevice: isAlreadyApproved,
      auction: toSafeAuctionForJoin(auction),
      team: toSafeTeamForJoin(team),
    },
  });
});

const uploadJoinFields = uploadImage.fields([
  { name: 'ownerPhoto', maxCount: 1 },
  { name: 'captainPhoto', maxCount: 1 },
  { name: 'logo', maxCount: 1 },
]);

router.post('/request', uploadJoinFields, handleJoinSubmit);
router.post('/submit', uploadJoinFields, handleJoinSubmit);

// Step 3: Check status of a join request (/status/:requestId and /status?requestId=...)
const handleJoinStatus = asyncHandler(async (req, res) => {
  const requestId = req.params.requestId || String(req.query.requestId || '').trim();
  if (!requestId) {
    throw new AppError('Request ID is required.', 400);
  }

  const reqDoc = await JoinRequest.findOne({ requestId });
  if (!reqDoc) {
    throw new AppError('Join request not found.', 404);
  }

  const [auction, team] = await Promise.all([
    Auction.findById(reqDoc.auction),
    Team.findById(reqDoc.team),
  ]);

  if (!auction || !team) {
    throw new AppError('Auction or team no longer exists.', 404);
  }

  let ownerToken = null;
  let effectiveStatus = reqDoc.status;

  if (reqDoc.status === 'approved') {
    if (
      team.joinStatus !== 'approved' ||
      Number(reqDoc.tokenVersion) !== Number(team.ownerTokenVersion || 1)
    ) {
      effectiveStatus = 'removed';
    } else {
      ownerToken = signOwnerToken({
        auctionId: auction._id,
        teamId: team._id,
        requestId: reqDoc.requestId,
        version: team.ownerTokenVersion || 1,
      });
    }
  }

  res.json({
    success: true,
    data: {
      status: effectiveStatus,
      requestId: reqDoc.requestId,
      rejectionReason: reqDoc.rejectionReason || team.rejectionReason || '',
      ownerToken,
      request: {
        ownerName: reqDoc.ownerName,
        captainName: reqDoc.captainName,
        ownerPhoto: reqDoc.ownerPhoto,
        captainPhoto: reqDoc.captainPhoto,
      },
      auction: toSafeAuctionForJoin(auction),
      team: toSafeTeamForJoin(team),
    },
  });
});

router.get('/status', handleJoinStatus);
router.get('/status/:requestId', handleJoinStatus);

export default router;
