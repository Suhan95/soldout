import crypto from 'crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generatePassKey(prefix = 'SOLD', length = 6) {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return `${prefix}-${code}`;
}

export async function generateUniqueAuctionKey(AuctionModel) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generatePassKey('AUC', 6);
    const exists = await AuctionModel.exists({ passKey: candidate });
    if (!exists) return candidate;
  }
  return generatePassKey('AUC', 8);
}

export async function generateUniqueTeamKey(TeamModel) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generatePassKey('TEAM', 6);
    const exists = await TeamModel.exists({ passKey: candidate });
    if (!exists) return candidate;
  }
  return generatePassKey('TEAM', 8);
}
