import mongoose from 'mongoose';
import { env } from './env.js';

let cachedPromise = globalThis.__soldoutMongoPromise || null;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);

  if (!cachedPromise) {
    cachedPromise = mongoose
      .connect(env.mongoUri)
      .then((conn) => {
        console.log(`MongoDB connected: ${conn.connection.host}`);
        return conn.connection;
      })
      .catch((err) => {
        cachedPromise = null;
        globalThis.__soldoutMongoPromise = null;
        throw err;
      });
    globalThis.__soldoutMongoPromise = cachedPromise;
  }

  return cachedPromise;
}
