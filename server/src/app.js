import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { UPLOADS_DIR } from './utils/upload.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import auctionRoutes from './routes/auction.routes.js';
import teamRoutes from './routes/team.routes.js';
import playerRoutes from './routes/player.routes.js';
import joinRoutes from './routes/join.routes.js';
import liveRoutes from './routes/live.routes.js';
import publicRoutes from './routes/public.routes.js';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: env.clientUrl.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please try again shortly.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many auth attempts, please wait and retry.' },
  });

  const joinLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many pass-key attempts. Please wait a few minutes.' },
  });

  app.use('/api', generalLimiter);
  app.use('/api/auth', authLimiter);
  app.use('/api/join', joinLimiter);

  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, app: 'soldout', status: 'ok' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/join', joinRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/auctions', liveRoutes);
  app.use('/api/auctions', auctionRoutes);
  app.use('/api/teams', teamRoutes);
  app.use('/api/players', playerRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
