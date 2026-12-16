import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { AppError } from './utils/errors.js';
import { UPLOADS_DIR } from './utils/upload.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import auctionRoutes from './routes/auction.routes.js';
import teamRoutes from './routes/team.routes.js';
import playerRoutes from './routes/player.routes.js';
import joinRoutes from './routes/join.routes.js';
import liveRoutes from './routes/live.routes.js';
import publicRoutes from './routes/public.routes.js';

function getAllowedOrigins() {
  const configured = env.clientUrl
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const vercelHosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
    .filter(Boolean)
    .map((host) => (host.startsWith('http') ? host : `https://${host}`));

  return new Set([...configured, ...vercelHosts]);
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = getAllowedOrigins();
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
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
    res.json({
      success: true,
      app: 'SOLDOUT',
      status: 'ok',
      dbConfigured: Boolean(env.mongoUri),
      dbReadyState: mongoose.connection.readyState,
    });
  });

  // Ensure MongoDB is connected on serverless cold starts before DB-backed routes run
  app.use('/api', async (_req, _res, next) => {
    try {
      await connectDB();
      next();
    } catch (err) {
      if (err instanceof AppError) {
        return next(err);
      }
      next(new AppError('Database unavailable. Check MONGODB_URI and MongoDB connectivity.', 503));
    }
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

const app = createApp();
export default app;
