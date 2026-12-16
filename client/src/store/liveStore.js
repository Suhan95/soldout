import { create } from 'zustand';
import { io } from 'socket.io-client';
import { api } from '../api/client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;
const HAS_SOCKET_SERVER =
  Boolean(import.meta.env.VITE_SOCKET_URL) ||
  (typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname));

let activeSocket = null;
let fallbackPollTimer = null;
let currentRoomParams = null;

export function getClientSessionId() {
  if (typeof window === 'undefined') return 'ssr';
  let id = sessionStorage.getItem('soldout_client_session_id');
  if (!id) {
    id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    sessionStorage.setItem('soldout_client_session_id', id);
  }
  return id;
}

export const useLiveStore = create((set, get) => ({
  snapshot: null,
  loading: false,
  error: '',
  connected: false,
  announcement: null, // { type: 'sold' | 'unsold', player, team, price }
  presence: null, // organizer-only viewer breakdown
  publicViewerCount: null, // optional public viewer count if enabled
  latestJoinRequest: null,
  ownerRemovedReason: '',
  reactions: [], // { id, emoji, timestamp }

  clearAnnouncement: () => set({ announcement: null }),
  clearLatestJoinRequest: () => set({ latestJoinRequest: null }),
  clearOwnerRemoved: () => set({ ownerRemovedReason: '' }),

  fetchLiveState: async (auctionId, options = {}) => {
    const params = {};
    if (options.viewerTeamId) params.viewerTeamId = options.viewerTeamId;
    if (options.role) params.role = options.role;

    const headers = {};
    if (options.role === 'owner' && options.ownerToken) {
      headers['x-owner-token'] = options.ownerToken;
    }

    const res = await api.get(`/auctions/${auctionId}/live-state`, { params, headers });
    const data = res.data.data;
    set({
      snapshot: data,
      loading: false,
      error: '',
      ...(options.role === 'organizer' && data.presence ? { presence: data.presence } : {}),
      ...(data.auction?.settings?.showViewerCountPublicly && data.presence
        ? { publicViewerCount: data.presence.watchingNow }
        : {}),
    });
    return data;
  },

  connectToAuction: (auctionId, options = {}) => {
    if (!auctionId) return;
    currentRoomParams = { auctionId, ...options };
    const clientSessionId = getClientSessionId();

    set({ loading: true, error: '', ownerRemovedReason: '' });
    get()
      .fetchLiveState(auctionId, options)
      .then(() => {
        if (!HAS_SOCKET_SERVER) {
          set({ connected: true });
        }
      })
      .catch((err) => set({ loading: false, error: err.message }));

    if (fallbackPollTimer) {
      clearInterval(fallbackPollTimer);
      fallbackPollTimer = null;
    }

    if (activeSocket) {
      activeSocket.disconnect();
      activeSocket = null;
    }

    if (!HAS_SOCKET_SERVER) {
      fallbackPollTimer = setInterval(() => {
        if (currentRoomParams) {
          get()
            .fetchLiveState(currentRoomParams.auctionId, currentRoomParams)
            .then(() => set({ connected: true }))
            .catch((err) => {
              if (err?.status === 401 && currentRoomParams?.role === 'owner') {
                localStorage.removeItem('soldout_owner_session');
                set({ ownerRemovedReason: err.message || 'Owner session ended.' });
              }
            });
        }
      }, 4500);
      return;
    }

    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });
    activeSocket = socket;

    const joinAppropriateRoom = () => {
      if (options.role === 'organizer') {
        const token = localStorage.getItem('soldout_token');
        socket.emit('organizer:joinRoom', { auctionId, token });
      } else if (options.role === 'owner') {
        socket.emit('owner:joinRoom', {
          auctionId,
          teamId: options.viewerTeamId,
          ownerToken: options.ownerToken,
          clientSessionId,
        });
      } else {
        socket.emit('auction:joinRoom', { auctionId, clientSessionId });
      }
    };

    socket.on('connect', () => {
      set({ connected: true });
      joinAppropriateRoom();
      if (currentRoomParams) {
        get()
          .fetchLiveState(currentRoomParams.auctionId, currentRoomParams)
          .catch(() => {});
      }
    });

    socket.on('disconnect', () => {
      set({ connected: false });
    });

    const applySnapshotFromEvent = (payload) => {
      if (payload?.snapshot) {
        if (currentRoomParams?.role === 'owner' || currentRoomParams?.role === 'organizer') {
          get()
            .fetchLiveState(currentRoomParams.auctionId, currentRoomParams)
            .catch(() => set({ snapshot: payload.snapshot }));
        } else {
          set({ snapshot: payload.snapshot });
        }
      } else if (currentRoomParams) {
        get()
          .fetchLiveState(currentRoomParams.auctionId, currentRoomParams)
          .catch(() => {});
      }
    };

    socket.on('auction:started', applySnapshotFromEvent);
    socket.on('auction:paused', applySnapshotFromEvent);
    socket.on('auction:resumed', applySnapshotFromEvent);
    socket.on('auction:completed', applySnapshotFromEvent);
    socket.on('auction:reauction', applySnapshotFromEvent);
    socket.on('player:picked', applySnapshotFromEvent);
    socket.on('player:live', applySnapshotFromEvent);
    socket.on('bidding:opened', applySnapshotFromEvent);
    socket.on('bid:update', applySnapshotFromEvent);
    socket.on('bid:undo', applySnapshotFromEvent);
    socket.on('team:update', applySnapshotFromEvent);
    socket.on('settings:updated', () => {
      if (currentRoomParams) {
        get()
          .fetchLiveState(currentRoomParams.auctionId, currentRoomParams)
          .catch(() => {});
      }
    });

    socket.on('presence:update', (presence) => {
      if (currentRoomParams?.role === 'organizer') {
        set({ presence });
      }
    });

    socket.on('public:viewer_count', ({ watchingNow }) => {
      set({ publicViewerCount: watchingNow });
    });

    socket.on('owner:join_request', ({ request }) => {
      if (currentRoomParams?.role === 'organizer') {
        set({ latestJoinRequest: request });
      }
    });

    socket.on('owner:removed', (payload) => {
      if (currentRoomParams?.role === 'owner') {
        const mySessionRaw = localStorage.getItem('soldout_owner_session');
        const mySession = mySessionRaw ? JSON.parse(mySessionRaw) : null;
        if (
          payload?.replacedByRequestId &&
          mySession?.requestId &&
          payload.replacedByRequestId === mySession.requestId
        ) {
          return;
        }
        localStorage.removeItem('soldout_owner_session');
        set({
          ownerRemovedReason: payload?.reason || 'Your owner access was removed by the organizer.',
        });
      }
    });

    socket.on('announcement:update', ({ announcement }) => {
      set((state) => ({
        snapshot: state.snapshot
          ? {
              ...state.snapshot,
              auction: {
                ...state.snapshot.auction,
                announcement,
              },
            }
          : state.snapshot,
      }));
    });

    socket.on('reaction:new', (reaction) => {
      set((state) => ({
        reactions: [...state.reactions.slice(-18), reaction],
      }));
      setTimeout(() => {
        set((state) => ({
          reactions: state.reactions.filter((r) => r.id !== reaction.id),
        }));
      }, 2800);
    });

    socket.on('player:sold', (payload) => {
      applySnapshotFromEvent(payload);
      set({
        announcement: {
          type: 'sold',
          player: payload.player,
          team: payload.team,
          price: payload.soldPrice,
        },
      });
      setTimeout(() => {
        set((s) => (s.announcement?.player?._id === payload.player?._id ? { announcement: null } : s));
      }, 4200);
    });

    socket.on('player:unsold', (payload) => {
      applySnapshotFromEvent(payload);
      set({
        announcement: {
          type: 'unsold',
          player: payload.player,
        },
      });
      setTimeout(() => {
        set((s) => (s.announcement?.player?._id === payload.player?._id ? { announcement: null } : s));
      }, 3200);
    });
  },

  disconnectFromAuction: () => {
    if (fallbackPollTimer) {
      clearInterval(fallbackPollTimer);
      fallbackPollTimer = null;
    }
    if (activeSocket) {
      if (currentRoomParams?.auctionId) {
        activeSocket.emit('auction:leaveRoom', { auctionId: currentRoomParams.auctionId });
      }
      activeSocket.disconnect();
      activeSocket = null;
    }
    currentRoomParams = null;
    set({
      connected: false,
      snapshot: null,
      announcement: null,
      presence: null,
      publicViewerCount: null,
      reactions: [],
    });
  },

  sendReaction: (auctionId, emoji) => {
    if (activeSocket && activeSocket.connected) {
      activeSocket.emit('reaction:send', { auctionId, emoji });
    }
  },

  broadcastAnnouncement: async (auctionId, message) => {
    const res = await api.post(`/auctions/${auctionId}/announcement`, { message });
    const announcement = res.data.data.announcement;
    set((state) => ({
      snapshot: state.snapshot
        ? { ...state.snapshot, auction: { ...state.snapshot.auction, announcement } }
        : state.snapshot,
    }));
    return announcement;
  },

  // Organizer Live Control Actions
  startAuction: async (auctionId) => {
    const res = await api.post(`/auctions/${auctionId}/start`);
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  pauseAuction: async (auctionId) => {
    const res = await api.post(`/auctions/${auctionId}/pause`);
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  resumeAuction: async (auctionId) => {
    const res = await api.post(`/auctions/${auctionId}/resume`);
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  completeAuction: async (auctionId) => {
    const res = await api.post(`/auctions/${auctionId}/complete`);
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  pickPlayer: async (auctionId, body) => {
    const res = await api.post(`/auctions/${auctionId}/pick-player`, body);
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  clearPick: async (auctionId) => {
    const res = await api.post(`/auctions/${auctionId}/clear-pick`);
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  startBidding: async (auctionId, playerId) => {
    const res = await api.post(`/auctions/${auctionId}/start-bidding`, { playerId });
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  placeBid: async (auctionId, { teamId, customAmount }) => {
    const payload = { teamId };
    if (customAmount !== undefined && customAmount !== '') {
      payload.customAmount = Number(customAmount);
    }
    const res = await api.post(`/auctions/${auctionId}/bid`, payload);
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  undoLastBid: async (auctionId) => {
    const res = await api.post(`/auctions/${auctionId}/undo-bid`);
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  markSold: async (auctionId) => {
    const res = await api.post(`/auctions/${auctionId}/sold`);
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  markUnsold: async (auctionId) => {
    const res = await api.post(`/auctions/${auctionId}/unsold`);
    set({ snapshot: res.data.data });
    return res.data.data;
  },

  startReauction: async (auctionId) => {
    const res = await api.post(`/auctions/${auctionId}/reauction`);
    set({ snapshot: res.data.data });
    return res.data.data;
  },
}));
