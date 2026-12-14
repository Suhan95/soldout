import { create } from 'zustand';
import { api } from '../api/client';

export const useAuctionStore = create((set, get) => ({
  auctions: [],
  currentAuction: null,
  currentStats: null,
  teams: [],
  players: [],
  loadingAuctions: false,
  loadingDetail: false,
  loadingTeams: false,
  loadingPlayers: false,

  fetchAuctions: async () => {
    set({ loadingAuctions: true });
    try {
      const res = await api.get('/auctions');
      set({ auctions: res.data.data.auctions, loadingAuctions: false });
      return res.data.data.auctions;
    } catch (err) {
      set({ loadingAuctions: false });
      throw err;
    }
  },

  fetchAuctionById: async (id) => {
    set({ loadingDetail: true });
    try {
      const res = await api.get(`/auctions/${id}`);
      const { auction, teamCount, playerStats } = res.data.data;
      set({
        currentAuction: auction,
        currentStats: { teamCount, playerStats },
        loadingDetail: false,
      });
      return auction;
    } catch (err) {
      set({ loadingDetail: false });
      throw err;
    }
  },

  createAuction: async (formData) => {
    const res = await api.post('/auctions', formData);
    const auction = res.data.data.auction;
    set((state) => ({ auctions: [auction, ...state.auctions] }));
    return auction;
  },

  updateAuction: async (id, formData) => {
    const res = await api.put(`/auctions/${id}`, formData);
    const auction = res.data.data.auction;
    set((state) => ({
      currentAuction: state.currentAuction?._id === id ? auction : state.currentAuction,
      auctions: state.auctions.map((a) => (a._id === id ? { ...a, ...auction } : a)),
    }));
    return auction;
  },

  deleteAuction: async (id) => {
    await api.delete(`/auctions/${id}`);
    set((state) => ({
      auctions: state.auctions.filter((a) => a._id !== id),
      currentAuction: state.currentAuction?._id === id ? null : state.currentAuction,
    }));
  },

  regenerateAuctionKey: async (id) => {
    const res = await api.post(`/auctions/${id}/regenerate-key`);
    const { auction } = res.data.data;
    set({ currentAuction: auction });
    return auction;
  },

  toggleOtherTeamPurses: async (id) => {
    const res = await api.patch(`/auctions/${id}/toggle-purses`);
    const { auction } = res.data.data;
    set({ currentAuction: auction });
    return auction;
  },

  togglePublicListing: async (id) => {
    const res = await api.patch(`/auctions/${id}/toggle-public`);
    const { auction } = res.data.data;
    set({ currentAuction: auction });
    return auction;
  },

  // Teams
  fetchTeams: async (auctionId) => {
    set({ loadingTeams: true });
    try {
      const res = await api.get(`/teams/auction/${auctionId}`);
      set({ teams: res.data.data.teams, loadingTeams: false });
      return res.data.data.teams;
    } catch (err) {
      set({ loadingTeams: false });
      throw err;
    }
  },

  createTeam: async (auctionId, formData) => {
    const res = await api.post(`/teams/auction/${auctionId}`, formData);
    const team = res.data.data.team;
    set((state) => ({ teams: [...state.teams, team] }));
    return team;
  },

  updateTeam: async (teamId, formData) => {
    const res = await api.put(`/teams/${teamId}`, formData);
    const team = res.data.data.team;
    set((state) => ({
      teams: state.teams.map((t) => (t._id === teamId ? { ...t, ...team } : t)),
    }));
    return team;
  },

  regenerateTeamKey: async (teamId) => {
    const res = await api.post(`/teams/${teamId}/regenerate-key`);
    const team = res.data.data.team;
    set((state) => ({
      teams: state.teams.map((t) => (t._id === teamId ? { ...t, ...team } : t)),
    }));
    return team;
  },

  revokeTeamKey: async (teamId) => {
    const res = await api.post(`/teams/${teamId}/revoke-key`);
    const team = res.data.data.team;
    set((state) => ({
      teams: state.teams.map((t) => (t._id === teamId ? { ...t, ...team } : t)),
    }));
    return team;
  },

  deleteTeam: async (teamId) => {
    await api.delete(`/teams/${teamId}`);
    set((state) => ({
      teams: state.teams.filter((t) => t._id !== teamId),
    }));
    // Refresh players in case retained players were released
    const auctionId = get().currentAuction?._id;
    if (auctionId) {
      get().fetchPlayers(auctionId).catch(() => {});
    }
  },

  // Players
  fetchPlayers: async (auctionId, filters = {}) => {
    set({ loadingPlayers: true });
    try {
      const res = await api.get(`/players/auction/${auctionId}`, { params: filters });
      set({ players: res.data.data.players, loadingPlayers: false });
      return res.data.data.players;
    } catch (err) {
      set({ loadingPlayers: false });
      throw err;
    }
  },

  createPlayer: async (auctionId, formData) => {
    const res = await api.post(`/players/auction/${auctionId}`, formData);
    const player = res.data.data.player;
    set((state) => ({ players: [player, ...state.players] }));
    return player;
  },

  updatePlayer: async (playerId, formData) => {
    const res = await api.put(`/players/${playerId}`, formData);
    const player = res.data.data.player;
    set((state) => ({
      players: state.players.map((p) => (p._id === playerId ? player : p)),
    }));
    return player;
  },

  retainPlayer: async (playerId, { teamId, price }) => {
    const res = await api.post(`/players/${playerId}/retain`, { teamId, price });
    const { player, team } = res.data.data;
    set((state) => ({
      players: state.players.map((p) => (p._id === playerId ? player : p)),
      teams: state.teams.map((t) => (t._id === team._id ? { ...t, ...team } : t)),
    }));
    return res.data.data;
  },

  unretainPlayer: async (playerId) => {
    const res = await api.post(`/players/${playerId}/unretain`);
    const { player, team } = res.data.data;
    set((state) => ({
      players: state.players.map((p) => (p._id === playerId ? player : p)),
      teams: team
        ? state.teams.map((t) => (t._id === team._id ? { ...t, ...team } : t))
        : state.teams,
    }));
    return res.data.data;
  },

  approvePlayer: async (playerId) => {
    const res = await api.post(`/players/${playerId}/approve`);
    const player = res.data.data.player;
    set((state) => ({
      players: state.players.map((p) => (p._id === playerId ? player : p)),
    }));
    return player;
  },

  rejectPlayer: async (playerId) => {
    await api.post(`/players/${playerId}/reject`);
    set((state) => ({
      players: state.players.filter((p) => p._id !== playerId),
    }));
  },

  deletePlayer: async (playerId) => {
    await api.delete(`/players/${playerId}`);
    set((state) => ({
      players: state.players.filter((p) => p._id !== playerId),
    }));
    const auctionId = get().currentAuction?._id;
    if (auctionId) {
      get().fetchTeams(auctionId).catch(() => {});
    }
  },
}));
