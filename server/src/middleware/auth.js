import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Auction } from '../models/Auction.js';
import { Team } from '../models/Team.js';
import { AppError, asyncHandler } from '../utils/errors.js';

export function signOwnerToken({ auctionId, teamId, requestId, version }) {
  return jwt.sign(
    {
      role: 'owner',
      auctionId: String(auctionId),
      teamId: String(teamId),
      requestId: String(requestId || ''),
      version: Number(version || 1),
    },
    env.jwtSecret,
    { expiresIn: '2d' }
  );
}

export async function verifyOwnerToken(token, expectedAuctionId = null, expectedTeamId = null) {
  if (!token) {
    throw new AppError('Owner session token required. Please wait for organizer approval.', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError('Owner session expired or invalid. Please rejoin with your pass key.', 401);
  }

  if (decoded.role !== 'owner') {
    throw new AppError('Invalid owner session token.', 401);
  }

  if (expectedAuctionId && String(decoded.auctionId) !== String(expectedAuctionId)) {
    throw new AppError('Owner session does not match this auction.', 403);
  }

  if (expectedTeamId && String(decoded.teamId) !== String(expectedTeamId)) {
    throw new AppError('Owner session does not match this team.', 403);
  }

  const team = await Team.findOne({
    _id: decoded.teamId,
    auction: decoded.auctionId,
  });

  if (!team || team.joinStatus !== 'approved') {
    throw new AppError('Your team access has been removed or is not approved.', 401);
  }

  if (Number(decoded.version || 1) !== Number(team.ownerTokenVersion || 1)) {
    throw new AppError('Your owner session was replaced or removed by the organizer.', 401);
  }

  return { decoded, team };
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please log in.', 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Invalid authentication token.', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError('Session expired or invalid token. Please log in again.', 401);
  }

  if (!decoded.userId) {
    throw new AppError('Organizer authentication required.', 401);
  }

  const user = await User.findById(decoded.userId);
  if (!user) {
    throw new AppError('User account no longer exists.', 401);
  }

  req.user = user;
  next();
});

export const verifyAuctionOwnership = (paramName = 'auctionId') =>
  asyncHandler(async (req, _res, next) => {
    const auctionId = req.params[paramName] || req.params.id;
    const auction = await Auction.findById(auctionId);

    if (!auction) {
      throw new AppError('Auction not found.', 404);
    }

    if (auction.organizer.toString() !== req.user._id.toString()) {
      throw new AppError('You do not have permission to manage this auction.', 403);
    }

    req.auction = auction;
    next();
  });
