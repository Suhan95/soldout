export function formatInr(amount) {
  const num = Math.round(Number(amount || 0));
  return `₹${num.toLocaleString('en-IN')}`;
}

export function toPublicAuctionDto(auction) {
  if (!auction) return null;
  return {
    _id: auction._id,
    name: auction.name,
    date: auction.date,
    logo: auction.logo || '',
    status: auction.status,
    purse: auction.purse,
    minSquad: auction.minSquad,
    maxSquad: auction.maxSquad,
    maxOverseas: auction.maxOverseas ?? null,
    isPublic: Boolean(auction.settings?.isPublic),
    settings: {
      timerEnabled: Boolean(auction.settings?.timerEnabled),
      timerSeconds: auction.settings?.timerSeconds ?? 30,
      isPublic: Boolean(auction.settings?.isPublic),
      allowReactions: auction.settings?.allowReactions !== false,
      showViewerCountPublicly: Boolean(auction.settings?.showViewerCountPublicly),
    },
    announcement: auction.announcement || { message: '', updatedAt: null },
    peakViewers: Number(auction.peakViewers || 0),
    createdAt: auction.createdAt,
  };
}

export function toPublicPlayerDto(player) {
  if (!player) return null;
  const soldTo =
    player.soldTo && typeof player.soldTo === 'object' && player.soldTo.name
      ? {
          _id: player.soldTo._id,
          name: player.soldTo.name,
          shortName: player.soldTo.shortName || '',
          color: player.soldTo.color || '#F5B301',
          logo: player.soldTo.logo || '',
          ownerName: player.soldTo.ownerName || '',
          captainName: player.soldTo.captainName || '',
        }
      : player.soldTo || null;

  return {
    _id: player._id,
    name: player.name,
    photo: player.photo || '',
    role: player.role,
    battingStyle: player.battingStyle || '',
    bowlingStyle: player.bowlingStyle || '',
    age: player.age ?? null,
    category: player.category || '',
    tags: Array.isArray(player.tags) ? player.tags : [],
    isOverseas: Boolean(player.isOverseas),
    basePrice: Number(player.basePrice || 0),
    status: player.status,
    soldTo,
    soldPrice: player.soldPrice !== null && player.soldPrice !== undefined ? Number(player.soldPrice) : null,
  };
}

export function computeRoleBalance(players = []) {
  const balance = {
    Batsman: 0,
    Bowler: 0,
    'All-rounder': 0,
    Wicketkeeper: 0,
  };
  for (const p of players) {
    if (p?.role && balance[p.role] !== undefined) {
      balance[p.role] += 1;
    }
  }
  return balance;
}

export function toPublicTeamDto(team, auction) {
  if (!team) return null;
  const rawPlayers = Array.isArray(team.players) ? team.players : [];
  const players = rawPlayers
    .map(toPublicPlayerDto)
    .filter(Boolean)
    .sort((a, b) => (b.soldPrice ?? b.basePrice ?? 0) - (a.soldPrice ?? a.basePrice ?? 0));

  const purseRemaining = Number(team.purseRemaining ?? 0);
  const purseTotal = Number(auction?.purse ?? 0);
  const purseSpent = Math.max(0, purseTotal - purseRemaining);
  const maxSquad = Number(auction?.maxSquad ?? 0);

  return {
    _id: team._id,
    name: team.name,
    shortName: team.shortName || '',
    logo: team.logo || '',
    color: team.color || '#F5B301',
    ownerName: team.ownerName || '',
    captainName: team.captainName || '',
    ownerPhoto: team.ownerPhoto || '',
    captainPhoto: team.captainPhoto || '',
    joinStatus: team.joinStatus || 'not_joined',
    purseSpent,
    purseRemaining,
    slotsLeft: Math.max(0, maxSquad - players.length),
    playerCount: players.length,
    roleBalance: computeRoleBalance(players),
    players,
  };
}
