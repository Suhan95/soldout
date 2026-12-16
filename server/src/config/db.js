import mongoose from 'mongoose';
import { env } from './env.js';
import { AppError } from '../utils/errors.js';

let cachedPromise = globalThis.__soldoutMongoPromise || null;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!env.mongoUri) {
    throw new AppError('Database connection string (MONGODB_URI) is not configured.', 503);
  }

  mongoose.set('strictQuery', true);

  if (!cachedPromise) {
    cachedPromise = mongoose
      .connect(env.mongoUri, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        socketTimeoutMS: 15000,
      })
      .then((conn) => {
        console.log(`MongoDB connected: ${conn.connection.host}`);
        return conn.connection;
      })
      .catch((err) => {
        cachedPromise = null;
        globalThis.__soldoutMongoPromise = null;
        if (err instanceof AppError) {
          throw err;
        }
        throw new AppError(
          `Database unavailable (${err.message}). Check MONGODB_URI and MongoDB Atlas network access.`,
          503
        );
      });
    globalThis.__soldoutMongoPromise = cachedPromise;
  }

  return cachedPromise;
}
