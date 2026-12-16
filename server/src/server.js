import http from 'http';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import app, { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { Auction } from './models/Auction.js';
import { verifyOwnerToken } from './middleware/auth.js';
import {
  registerViewerSocket,
  unregisterViewerSocket,
  buildPresenceSnapshot,
} from './utils/presenceTracker.js';

const FORBIDDEN_CLIENT_EVENTS = [
  'player:live',
  'player:picked',
  'bid:update',
  'bid:undo',
  'player:sold',
  'player:unsold',
  'auction:started',
  'auction:paused',
  'auction:resumed',
  'auction:completed',
  'auction:reauction',
  'team:update',
  'organizer:bid',
  'organizer:sold',
  'organizer:unsold',
  'owner:approved',
  'owner:rejected',
  'owner:removed',
  'owner:join_request',
  'presence:update',
  'announcement:update',
];

const ALLOWED_EMOJIS = ['👏', '🔥', '🏏', '💰', '⚡', '🎉'];

async function bootstrap() {
  await connectDB();

  const localApp = createApp();
  const server = http.createServer(localApp);

  const io = new SocketIOServer(server, {
    cors: {
      origin: env.clientUrl.split(',').map((s) => s.trim()),
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  localApp.set('io', io);

  io.on('connection', (socket) => {
    const joinedAuctions = new Set();
    const reactionTimestamps = [];

    socket.on('auction:joinRoom', async ({ auctionId, clientSessionId } = {}) => {
      if (!auctionId || typeof auctionId !== 'string') return;
      socket.join(`auction:${auctionId}`);
      joinedAuctions.add(auctionId);

      // Register spectator presence unless this socket already authenticated as organizer or owner
      if (!socket.data.authenticatedRole) {
        await registerViewerSocket(io, {
          auctionId,
          socketId: socket.id,
          clientSessionId: clientSessionId || socket.id,
          role: 'spectator',
        });
      }
    });

    socket.on('auction:leaveRoom', ({ auctionId } = {}) => {
      if (!auctionId || typeof auctionId !== 'string') return;
      socket.leave(`auction:${auctionId}`);
      joinedAuctions.delete(auctionId);
      unregisterViewerSocket(io, { auctionId, socketId: socket.id });
    });

    // Organizer-authenticated room for Join Requests & Live Presence
    socket.on('organizer:joinRoom', async ({ auctionId, token } = {}, ack) => {
      try {
        if (!auctionId || !token) {
          throw new Error('Organizer token required.');
        }
        const decoded = jwt.verify(token, env.jwtSecret);
        if (!decoded.userId) {
          throw new Error('Invalid organizer token.');
        }
        const auction = await Auction.findById(auctionId).select('organizer').lean();
        if (!auction || String(auction.organizer) !== String(decoded.userId)) {
          throw new Error('Unauthorized: you do not own this auction.');
        }

        socket.data.authenticatedRole = 'organizer';
        socket.join(`auction:${auctionId}`);
        socket.join(`organizer:${auctionId}`);
        joinedAuctions.add(auctionId);

        const presence = buildPresenceSnapshot(auctionId);
        socket.emit('presence:update', presence);
        if (typeof ack === 'function') ack({ success: true, presence });
      } catch (err) {
        const msg = err.message || 'Organizer socket authorization failed.';
        socket.emit('socket:error', { code: 'UNAUTHORIZED', message: msg });
        if (typeof ack === 'function') ack({ success: false, message: msg });
      }
    });

    // Owner-authenticated room (verifies signed owner session token issued after approval)
    socket.on('owner:joinRoom', async ({ auctionId, teamId, ownerToken, clientSessionId } = {}, ack) => {
      try {
        const { team } = await verifyOwnerToken(ownerToken, auctionId, teamId);
        socket.data.authenticatedRole = 'owner';
        socket.data.teamId = String(team._id);

        socket.join(`auction:${auctionId}`);
        socket.join(`owner:${team._id}`);
        joinedAuctions.add(auctionId);

        await registerViewerSocket(io, {
          auctionId,
          socketId: socket.id,
          clientSessionId: clientSessionId || socket.id,
          role: 'owner',
          teamId: String(team._id),
        });

        if (typeof ack === 'function') ack({ success: true });
      } catch (err) {
        const msg = err.message || 'Owner session unauthorized.';
        socket.emit('owner:removed', { teamId, reason: msg });
        if (typeof ack === 'function') ack({ success: false, message: msg });
      }
    });

    // Waiting screen watch room for pending join request
    socket.on('join:watchRequest', ({ requestId } = {}) => {
      if (requestId && typeof requestId === 'string') {
        socket.join(`join:${requestId}`);
      }
    });

    // Spectator floating emoji reactions (rate-limited: max 5 per 10s)
    socket.on('reaction:send', async ({ auctionId, emoji } = {}) => {
      if (!auctionId || typeof auctionId !== 'string') return;
      if (!ALLOWED_EMOJIS.includes(emoji)) return;

      const now = Date.now();
      while (reactionTimestamps.length > 0 && now - reactionTimestamps[0] > 10000) {
        reactionTimestamps.shift();
      }
      if (reactionTimestamps.length >= 5) {
        socket.emit('socket:error', {
          code: 'RATE_LIMITED',
          message: 'Slow down! Too many reactions.',
        });
        return;
      }

      const auction = await Auction.findById(auctionId).select('settings.allowReactions').lean();
      if (!auction || auction.settings?.allowReactions === false) return;

      reactionTimestamps.push(now);
      io.to(`auction:${auctionId}`).emit('reaction:new', {
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        emoji,
        timestamp: now,
      });
    });

    socket.on('disconnect', () => {
      for (const auctionId of joinedAuctions) {
        unregisterViewerSocket(io, { auctionId, socketId: socket.id });
      }
      joinedAuctions.clear();
    });

    // Reject any attempt by owner/spectator clients to emit organizer-only events
    for (const evt of FORBIDDEN_CLIENT_EVENTS) {
      socket.on(evt, (_payload, ack) => {
        const errPayload = {
          code: 'UNAUTHORIZED_SOCKET_EVENT',
          message: `Read-only socket cannot emit organizer event "${evt}".`,
        };
        socket.emit('socket:error', errPayload);
        if (typeof ack === 'function') {
          ack({ success: false, ...errPayload });
        }
      });
    }
  });

  server.listen(env.port, () => {
    console.log(`SOLDOUT server running on http://localhost:${env.port}`);
  });
}

if (!process.env.VERCEL) {
  bootstrap().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
