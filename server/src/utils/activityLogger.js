import { ActivityLog } from '../models/ActivityLog.js';

export async function logActivity(auctionId, type, message, meta = {}) {
  try {
    await ActivityLog.create({
      auction: auctionId,
      type,
      message,
      meta,
      timestamp: new Date(),
    });
  } catch (err) {
    console.warn('[ActivityLog] Failed to record entry:', err.message);
  }
}
