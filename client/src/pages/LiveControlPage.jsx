import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shuffle,
  Search,
  Play,
  Gavel,
  RotateCcw,
  Pause,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Flag,
  ExternalLink,
  Sparkles,
  History,
  AlertCircle,
  Eye,
  UserCheck,
  Megaphone,
  ScrollText,
  Volume2,
  VolumeX,
  Download,
  X,
} from 'lucide-react';
import AuctionLayout from '../components/AuctionLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import SoldUnsoldOverlay from '../components/SoldUnsoldOverlay';
import Modal from '../components/Modal';
import JoinRequestsPanel from '../components/JoinRequestsPanel';
import { useLiveStore } from '../store/liveStore';
import { useAuctionStore } from '../store/auctionStore';
import { useToastStore } from '../store/toastStore';
import { api, resolveMediaUrl } from '../api/client';
import { formatCurrency, PLAYER_ROLES } from '../utils/format';
import {
  isSoundMuted,
  setSoundMuted,
  playBidSound,
  playSoldSound,
  playJoinRequestSound,
} from '../utils/sound';

export default function LiveControlPage() {
  const { id: auctionId } = useParams();
  const toast = useToastStore();
  const { fetchAuctionById } = useAuctionStore();
  const {
    snapshot,
    loading,
    connected,
    announcement,
    presence,
    latestJoinRequest,
    clearAnnouncement,
    clearLatestJoinRequest,
    connectToAuction,
    disconnectFromAuction,
    broadcastAnnouncement,
    pauseAuction,
    resumeAuction,
    completeAuction,
    pickPlayer,
    clearPick,
    startBidding,
    placeBid,
    undoLastBid,
    markSold,
    markUnsold,
    startReauction,
  } = useLiveStore();

  const [roleFilter, setRoleFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [manualSearch, setManualSearch] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const [customTeamId, setCustomTeamId] = useState('');
  const [customAmount, setCustomAmount] = useState('');

  const [muted, setMuted] = useState(() => isSoundMuted());
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [requestsRefreshSignal, setRequestsRefreshSignal] = useState(0);

  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announceText, setAnnounceText] = useState('');

  const [logOpen, setLogOpen] = useState(false);
  const [activityLogs, setActivityLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  useEffect(() => {
    if (!auctionId) return;
    connectToAuction(auctionId, { role: 'organizer' });
    api
      .get(`/auctions/${auctionId}/join-requests`)
      .then((res) => setPendingRequestsCount(res.data.data.pendingCount || 0))
      .catch(() => {});
    return () => disconnectFromAuction();
  }, [auctionId, connectToAuction, disconnectFromAuction]);

  // Toast + Sound Alert when a new owner join request arrives
  useEffect(() => {
    if (!latestJoinRequest) return;
    playJoinRequestSound();
    toast.info(
      `New join request: ${latestJoinRequest.ownerName} for ${latestJoinRequest.team?.name || 'Team'}`
    );
    setPendingRequestsCount((c) => c + 1);
    setRequestsRefreshSignal((n) => n + 1);
    clearLatestJoinRequest();
  }, [latestJoinRequest, clearLatestJoinRequest, toast]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const openActivityLog = async () => {
    setLogOpen(true);
    setLoadingLogs(true);
    try {
      const res = await api.get(`/auctions/${auctionId}/activity-log`);
      setActivityLogs(res.data.data.logs || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingLogs(false);
    }
  };

  const downloadActivityCsv = async () => {
    try {
      const res = await api.get(`/auctions/${auctionId}/activity-log/csv`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${auction?.name || 'auction'}-activity-log.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleBroadcastAnnouncement = async (e) => {
    e.preventDefault();
    try {
      await broadcastAnnouncement(auctionId, announceText.trim());
      toast.success(announceText.trim() ? 'Announcement sent to all screens!' : 'Announcement cleared.');
      setAnnounceOpen(false);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const auction = snapshot?.auction;
  const pickedPlayer = snapshot?.pickedPlayer;
  const currentPlayer = snapshot?.currentPlayer;
  const leadingTeam = snapshot?.leadingTeam;
  const teams = snapshot?.teams || [];
  const bids = snapshot?.bids || [];
  const progress = snapshot?.progress || {};
  const upcomingPlayers = snapshot?.upcomingPlayers || [];
  const unsoldPlayers = snapshot?.unsoldPlayers || [];

  useEffect(() => {
    if (teams.length > 0 && !customTeamId) {
      setCustomTeamId(teams[0]._id);
    }
  }, [teams, customTeamId]);

  const categories = useMemo(() => {
    const set = new Set();
    upcomingPlayers.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [upcomingPlayers]);

  const filteredManualPlayers = useMemo(() => {
    return upcomingPlayers.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (manualSearch.trim()) {
        const q = manualSearch.trim().toLowerCase();
        if (!p.name.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [upcomingPlayers, roleFilter, categoryFilter, manualSearch]);

  const runAction = async (key, fn, successMsg) => {
    setBusyAction(key);
    try {
      await fn();
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handlePauseToggle = () => {
    if (!auction) return;
    if (auction.status === 'live') {
      runAction('pause', async () => {
        await pauseAuction(auctionId);
        await fetchAuctionById(auctionId).catch(() => {});
      }, 'Auction paused.');
    } else if (auction.status === 'paused') {
      runAction('resume', async () => {
        await resumeAuction(auctionId);
        await fetchAuctionById(auctionId).catch(() => {});
      }, 'Auction resumed!');
    }
  };

  const handleCompleteAuction = () => {
    if (!window.confirm('Mark this auction as COMPLETED? No further bidding can occur.')) return;
    runAction('complete', async () => {
      await completeAuction(auctionId);
      await fetchAuctionById(auctionId).catch(() => {});
    }, 'Auction completed!');
  };

  const handleCustomBid = (e) => {
    e.preventDefault();
    if (!customTeamId || !customAmount) return;
    runAction('customBid', async () => {
      await placeBid(auctionId, { teamId: customTeamId, customAmount: Number(customAmount) });
      setCustomAmount('');
    });
  };

  const isNotStarted = auction && ['draft', 'ready'].includes(auction.status);
  const isPaused = auction?.status === 'paused';
  const isCompleted = auction?.status === 'completed';

  return (
    <AuctionLayout>
      <SoldUnsoldOverlay announcement={announcement} onDismiss={clearAnnouncement} />

      <Modal
        open={requestsOpen}
        onClose={() => setRequestsOpen(false)}
        title="OWNER JOIN REQUESTS"
        subtitle="Approve, reject, edit details, or remove active owners."
      >
        <JoinRequestsPanel
          auctionId={auctionId}
          refreshSignal={requestsRefreshSignal}
          onUpdated={(data) => setPendingRequestsCount(data.pendingCount || 0)}
        />
      </Modal>

      <Modal
        open={logOpen}
        onClose={() => setLogOpen(false)}
        title="AUCTION ACTIVITY LOG"
        subtitle="Timestamped audit trail for resolving any disputes."
      >
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={downloadActivityCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B301] px-3.5 py-2 text-xs font-bold text-[#0A0A0A]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
          {loadingLogs ? (
            <LoadingSpinner label="Loading activity log..." />
          ) : activityLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#A8A8A8]">No activity recorded yet.</p>
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {activityLogs.map((log) => (
                <div
                  key={log._id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="rounded bg-[#161616] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#F5B301]">
                      {log.type}
                    </span>
                    <p className="mt-1 text-[#FFFFFF]">{log.message}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-[#A8A8A8]">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={announceOpen}
        onClose={() => setAnnounceOpen(false)}
        title="BROADCAST ANNOUNCEMENT"
        subtitle="Displays as a live banner on all owner and spectator screens."
      >
        <form onSubmit={handleBroadcastAnnouncement} className="space-y-4">
          <input
            type="text"
            maxLength={300}
            value={announceText}
            onChange={(e) => setAnnounceText(e.target.value)}
            placeholder="e.g. Lunch break, resuming at 2:00 PM"
            className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-3 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
          />
          <div className="flex justify-between gap-2">
            <button
              type="button"
              onClick={async () => {
                setAnnounceText('');
                await broadcastAnnouncement(auctionId, '');
                toast.success('Announcement cleared.');
                setAnnounceOpen(false);
              }}
              className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2 text-xs font-semibold text-[#EF4444]"
            >
              Clear Active Banner
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#F5B301] px-5 py-2 text-xs font-bold text-[#0A0A0A]"
            >
              Broadcast Now
            </button>
          </div>
        </form>
      </Modal>

      {loading && !snapshot ? (
        <LoadingSpinner label="Connecting to live auction floor..." />
      ) : !auction ? (
        <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-8 text-center text-sm text-[#A8A8A8]">
          Could not load live auction state.
        </div>
      ) : isNotStarted ? (
        <div className="rounded-2xl border border-[#F5B301]/40 bg-[#161616] p-10 text-center">
          <Gavel className="mx-auto h-12 w-12 text-[#F5B301]" />
          <h2 className="mt-4 font-display text-4xl tracking-wide text-[#FFFFFF]">
            AUCTION HAS NOT STARTED YET
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#A8A8A8]">
            Run the pre-start checklist and confirm launch to unlock the live bidding floor.
          </p>
          <Link
            to={`/auctions/${auctionId}/start`}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#F5B301] px-6 py-3 text-sm font-bold text-[#0A0A0A]"
          >
            <Play className="h-4 w-4" />
            Go to Pre-Start Checklist &amp; Start
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top Control Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                  connected
                    ? 'border border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                    : 'border border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
                {connected ? 'Socket Live' : 'Reconnecting'}
              </span>

              <div className="flex items-center gap-3 text-xs text-[#A8A8A8]">
                <span>
                  Remaining: <strong className="text-[#F5B301]">{progress.available ?? 0}</strong>
                </span>
                <span>·</span>
                <span>
                  Sold: <strong className="text-[#22C55E]">{progress.sold ?? 0}</strong>
                </span>
                <span>·</span>
                <span>
                  Unsold: <strong className="text-[#EF4444]">{progress.unsold ?? 0}</strong>
                </span>
                <span>·</span>
                <span>
                  Round:{' '}
                  <strong className="text-[#FFFFFF]">
                    {(auction.liveState?.reauctionRound || 0) + 1}
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {presence && (
                <div
                  className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-1.5 text-xs"
                  title="Organizer-only live presence breakdown"
                >
                  <Eye className="h-3.5 w-3.5 text-[#F5B301]" />
                  <span className="font-bold text-[#FFFFFF]">
                    Watching now: {presence.watchingNow ?? 0}
                  </span>
                  <span className="text-[#A8A8A8]">
                    (Owners {presence.ownersOnline ?? 0}/{presence.totalTeams ?? teams.length} ·
                    Spectators {presence.spectatorsOnline ?? 0} · Peak {presence.peakViewers ?? 0} ·
                    Unique {presence.totalUniqueViewers ?? 0})
                  </span>
                </div>
              )}

              <button
                onClick={() => setRequestsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#F5B301]" />
                Join Requests
                {pendingRequestsCount > 0 && (
                  <span className="rounded-full bg-[#F5B301] px-1.5 py-0.5 text-[10px] font-bold text-[#0A0A0A]">
                    {pendingRequestsCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => {
                  setAnnounceText(auction.announcement?.message || '');
                  setAnnounceOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
              >
                <Megaphone className="h-3.5 w-3.5 text-[#F5B301]" />
                Announce
              </button>

              <button
                onClick={openActivityLog}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
              >
                <ScrollText className="h-3.5 w-3.5 text-[#F5B301]" />
                Log
              </button>

              <button
                onClick={toggleMute}
                className="inline-flex items-center gap-1 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-2.5 py-2 text-xs text-[#FFFFFF] hover:border-[#F5B301]"
                title={muted ? 'Unmute sounds' : 'Mute sounds'}
              >
                {muted ? (
                  <VolumeX className="h-3.5 w-3.5 text-[#EF4444]" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-[#F5B301]" />
                )}
              </button>

              <a
                href={`/auction/${auctionId}/live`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#F5B301]" />
                Public Live View
              </a>

              {!isCompleted && (
                <>
                  <button
                    onClick={handlePauseToggle}
                    disabled={Boolean(busyAction)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                      isPaused
                        ? 'border-[#22C55E] bg-[#22C55E] text-[#0A0A0A]'
                        : 'border-[#F5B301]/50 bg-[#0A0A0A] text-[#F5B301] hover:border-[#F5B301]'
                    }`}
                  >
                    {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    {isPaused ? 'Resume Auction' : 'Pause Auction'}
                  </button>

                  {!currentPlayer && unsoldPlayers.length > 0 && (
                    <button
                      onClick={() =>
                        runAction(
                          'reauction',
                          () => startReauction(auctionId),
                          'Unsold players returned to available pool!'
                        )
                      }
                      disabled={Boolean(busyAction)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5B301]/50 bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#F5B301] hover:bg-[#F5B301]/10"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Re-Auction Unsold ({unsoldPlayers.length})
                    </button>
                  )}

                  {!currentPlayer && (
                    <button
                      onClick={handleCompleteAuction}
                      disabled={Boolean(busyAction)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#A8A8A8] hover:border-[#EF4444] hover:text-[#EF4444]"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      End Auction
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {isPaused && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F5B301]/50 bg-[#F5B301]/10 px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F5B301]">
                <AlertCircle className="h-5 w-5" />
                AUCTION PAUSED — Resume the auction to pick players or record bids.
              </div>
              <button
                onClick={handlePauseToggle}
                className="rounded-xl bg-[#F5B301] px-4 py-1.5 text-xs font-bold text-[#0A0A0A]"
              >
                Resume Now
              </button>
            </div>
          )}

          {isCompleted ? (
            <div className="rounded-2xl border border-[#22C55E]/40 bg-[#161616] p-10 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-[#22C55E]" />
              <h2 className="mt-4 font-display text-4xl text-[#FFFFFF]">AUCTION COMPLETED</h2>
              <p className="mt-2 text-sm text-[#A8A8A8]">
                Finalized with {progress.sold ?? 0} sold players and {progress.unsold ?? 0} unsold.
              </p>
              <a
                href={`/auction/${auctionId}/live`}
                target="_blank"
                rel="noreferrer"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A]"
              >
                View Final Squads
              </a>
            </div>
          ) : !currentPlayer ? (
            /* SECTION 3: SELECT NEXT PLAYER + REVEAL ANIMATION */
            <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
              <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5 sm:p-6">
                <h2 className="font-display text-3xl tracking-wide text-[#FFFFFF]">
                  SELECT NEXT PLAYER
                </h2>
                <p className="mt-1 text-xs text-[#A8A8A8]">
                  Filter by role or category/set, then draw randomly or pick manually.
                </p>

                {/* Role filter chips */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {['all', ...PLAYER_ROLES].map((r) => (
                    <button
                      key={r}
                      onClick={() => setRoleFilter(r)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        roleFilter === r
                          ? 'bg-[#F5B301] text-[#0A0A0A]'
                          : 'border border-[#2B2B2B] bg-[#0A0A0A] text-[#A8A8A8] hover:text-[#FFFFFF]'
                      }`}
                    >
                      {r === 'all' ? 'All Roles' : r}
                    </button>
                  ))}
                </div>

                {/* Category / Set chips */}
                {categories.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      onClick={() => setCategoryFilter('all')}
                      className={`rounded-lg px-3 py-1 text-xs font-medium ${
                        categoryFilter === 'all'
                          ? 'border border-[#F5B301] bg-[#F5B301]/15 text-[#F5B301]'
                          : 'border border-[#2B2B2B] bg-[#0A0A0A] text-[#A8A8A8]'
                      }`}
                    >
                      All Sets
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setCategoryFilter(cat)}
                        className={`rounded-lg px-3 py-1 text-xs font-medium ${
                          categoryFilter === cat
                            ? 'border border-[#F5B301] bg-[#F5B301]/15 text-[#F5B301]'
                            : 'border border-[#2B2B2B] bg-[#0A0A0A] text-[#A8A8A8]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}

                {/* Random Pick Buttons */}
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <button
                    disabled={isPaused || upcomingPlayers.length === 0 || Boolean(busyAction)}
                    onClick={() =>
                      runAction('pickRandom', () => pickPlayer(auctionId, { mode: 'random' }))
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5B301] px-4 py-3 text-sm font-bold text-[#0A0A0A] hover:opacity-90 disabled:opacity-40"
                  >
                    <Shuffle className="h-4 w-4" />
                    Pick Random Player
                  </button>

                  <button
                    disabled={
                      isPaused || filteredManualPlayers.length === 0 || Boolean(busyAction)
                    }
                    onClick={() =>
                      runAction('pickFiltered', () =>
                        pickPlayer(auctionId, {
                          mode: 'category',
                          role: roleFilter,
                          category: categoryFilter,
                        })
                      )
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#F5B301]/50 bg-[#0A0A0A] px-4 py-3 text-sm font-bold text-[#F5B301] hover:bg-[#F5B301]/10 disabled:opacity-40"
                  >
                    <Sparkles className="h-4 w-4" />
                    Random From Filter ({filteredManualPlayers.length})
                  </button>
                </div>

                {/* Manual Searchable List */}
                <div className="mt-6 border-t border-[#2B2B2B] pt-4">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A8A8A8]" />
                    <input
                      type="text"
                      value={manualSearch}
                      onChange={(e) => setManualSearch(e.target.value)}
                      placeholder="Search available players to pick manually..."
                      className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] py-2.5 pr-4 pl-10 text-sm text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
                    />
                  </div>

                  <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                    {filteredManualPlayers.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#2B2B2B] bg-[#0A0A0A] p-6 text-center text-xs text-[#A8A8A8]">
                        No available players match this filter.
                        {unsoldPlayers.length > 0 && ' Use Re-Auction Unsold above to bring back unsold players.'}
                      </div>
                    ) : (
                      filteredManualPlayers.map((p) => (
                        <div
                          key={p._id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#FFFFFF]">{p.name}</p>
                            <p className="text-xs text-[#A8A8A8]">
                              {p.role} · {p.category} · Base{' '}
                              <span className="font-semibold text-[#F5B301]">
                                {formatCurrency(p.basePrice)}
                              </span>
                            </p>
                          </div>
                          <button
                            disabled={isPaused || Boolean(busyAction)}
                            onClick={() =>
                              runAction(`manual-${p._id}`, () =>
                                pickPlayer(auctionId, { mode: 'manual', playerId: p._id })
                              )
                            }
                            className="shrink-0 rounded-lg border border-[#2B2B2B] bg-[#161616] px-3 py-1.5 text-xs font-semibold text-[#F5B301] hover:border-[#F5B301] disabled:opacity-40"
                          >
                            Select
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Reveal Spotlight Card + START BIDDING */}
              <div className="flex flex-col justify-center rounded-2xl border border-[#2B2B2B] bg-[#161616] p-6">
                <AnimatePresence mode="wait">
                  {pickedPlayer ? (
                    <motion.div
                      key={pickedPlayer._id}
                      initial={{ opacity: 0, rotateY: 75, scale: 0.92 }}
                      animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.45, type: 'spring' }}
                      className="rounded-2xl border border-[#F5B301]/60 bg-[#0A0A0A] p-6 text-center gold-border-glow"
                    >
                      <span className="inline-block rounded-full border border-[#F5B301]/40 bg-[#F5B301]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#F5B301]">
                        Up Next On Block
                      </span>

                      {pickedPlayer.photo ? (
                        <img
                          src={resolveMediaUrl(pickedPlayer.photo)}
                          alt={pickedPlayer.name}
                          className="mx-auto mt-5 h-28 w-28 rounded-2xl border border-[#2B2B2B] object-cover"
                        />
                      ) : (
                        <div className="mx-auto mt-5 flex h-28 w-28 items-center justify-center rounded-2xl border border-[#F5B301]/30 bg-[#161616] font-display text-4xl text-[#F5B301]">
                          {pickedPlayer.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <h3 className="mt-4 font-display text-4xl tracking-wider text-[#FFFFFF]">
                        {pickedPlayer.name}
                      </h3>
                      <p className="mt-1 text-sm font-medium text-[#A8A8A8]">
                        {pickedPlayer.role} · {pickedPlayer.category} · Age {pickedPlayer.age}
                      </p>
                      <p className="mt-1 text-xs text-[#A8A8A8]">
                        {pickedPlayer.battingStyle}
                        {pickedPlayer.bowlingStyle && pickedPlayer.bowlingStyle !== 'None'
                          ? ` · ${pickedPlayer.bowlingStyle}`
                          : ''}
                      </p>

                      <div className="mt-5 rounded-xl border border-[#2B2B2B] bg-[#161616] p-3">
                        <p className="text-[11px] uppercase tracking-wider text-[#A8A8A8]">
                          Base Price
                        </p>
                        <p className="font-display text-4xl text-[#F5B301] gold-glow">
                          {formatCurrency(pickedPlayer.basePrice)}
                        </p>
                      </div>

                      <button
                        disabled={isPaused || Boolean(busyAction)}
                        onClick={() =>
                          runAction(
                            'startBidding',
                            () => startBidding(auctionId, pickedPlayer._id),
                            `Bidding opened for ${pickedPlayer.name}!`
                          )
                        }
                        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F5B301] py-3.5 text-base font-bold text-[#0A0A0A] shadow-lg transition-transform hover:scale-[1.01] disabled:opacity-40"
                      >
                        <Gavel className="h-5 w-5" />
                        START BIDDING
                      </button>

                      <button
                        disabled={Boolean(busyAction)}
                        onClick={() => runAction('clearPick', () => clearPick(auctionId))}
                        className="mt-2.5 w-full rounded-xl border border-[#2B2B2B] py-2 text-xs font-medium text-[#A8A8A8] hover:text-[#FFFFFF]"
                      >
                        Pick Different Player
                      </button>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="empty-pick"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="py-12 text-center"
                    >
                      <Sparkles className="mx-auto h-10 w-10 text-[#F5B301]/60" />
                      <h3 className="mt-3 font-display text-2xl text-[#FFFFFF]">
                        NO PLAYER PICKED YET
                      </h3>
                      <p className="mx-auto mt-1 max-w-xs text-xs text-[#A8A8A8]">
                        Select a player from the left panel to preview their reveal card, then click
                        START BIDDING.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          ) : (
            /* SECTION 4: LIVE BIDDING ROUND CONTROLS */
            <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
              {/* Left Column: Live Player + Team Bid Buttons */}
              <div className="space-y-6">
                {/* Live Player Spotlight */}
                <div className="rounded-2xl border border-[#F5B301]/50 bg-[#161616] p-5 sm:p-6 gold-border-glow">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-4">
                      {currentPlayer.photo ? (
                        <img
                          src={resolveMediaUrl(currentPlayer.photo)}
                          alt={currentPlayer.name}
                          className="h-24 w-24 rounded-2xl border border-[#2B2B2B] object-cover"
                        />
                      ) : (
                        <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-[#F5B301]/40 bg-[#0A0A0A] font-display text-4xl text-[#F5B301]">
                          {currentPlayer.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#22C55E]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#22C55E]">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22C55E]" />
                            Live On Block
                          </span>
                          <span className="rounded bg-[#0A0A0A] px-2 py-0.5 text-xs font-semibold text-[#F5B301]">
                            {currentPlayer.category}
                          </span>
                          {currentPlayer.isOverseas && (
                            <span className="rounded bg-[#F5B301]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#F5B301]">
                              Guest
                            </span>
                          )}
                        </div>
                        <h2 className="mt-1.5 font-display text-4xl tracking-wider text-[#FFFFFF]">
                          {currentPlayer.name}
                        </h2>
                        <p className="text-xs text-[#A8A8A8]">
                          {currentPlayer.role} · Age {currentPlayer.age} ·{' '}
                          {currentPlayer.battingStyle}
                          {currentPlayer.bowlingStyle && currentPlayer.bowlingStyle !== 'None'
                            ? ` · ${currentPlayer.bowlingStyle}`
                            : ''}
                        </p>
                        {currentPlayer.statsNote && (
                          <p className="mt-1 text-xs text-[#F5B301]/90">{currentPlayer.statsNote}</p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#2B2B2B] bg-[#0A0A0A] px-5 py-3 text-right">
                      <p className="text-[11px] uppercase tracking-wider text-[#A8A8A8]">
                        {leadingTeam ? 'Current Bid' : 'Base Price (Opening)'}
                      </p>
                      <motion.p
                        key={auction.liveState?.currentBid}
                        initial={{ scale: 1.12 }}
                        animate={{ scale: 1 }}
                        className="font-display text-5xl text-[#F5B301] gold-glow"
                      >
                        {formatCurrency(auction.liveState?.currentBid ?? currentPlayer.basePrice)}
                      </motion.p>
                      <p className="mt-0.5 text-sm font-bold text-[#FFFFFF]">
                        {leadingTeam ? leadingTeam.name : 'Bidding open at base price'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* One Big Button Per Team */}
                <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                        TAP TEAM TO RECORD BID
                      </h3>
                      <p className="text-xs text-[#A8A8A8]">
                        {leadingTeam
                          ? `Next bid: ${formatCurrency(snapshot.nextBidAmount)} (+${formatCurrency(snapshot.currentIncrement)})`
                          : `First bid opens at base price: ${formatCurrency(currentPlayer.basePrice)}`}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {teams.map((team) => {
                      const eligible = team.eligibility?.eligible;
                      const reason = team.eligibility?.reason || '';
                      const isLeading = leadingTeam && String(leadingTeam._id) === String(team._id);
                      const disabled = isPaused || !eligible || Boolean(busyAction);
                      const isOwnerOnline = (presence?.onlineTeamIds || []).includes(String(team._id));

                      return (
                        <button
                          key={team._id}
                          type="button"
                          disabled={disabled}
                          title={disabled ? reason || 'Unavailable' : `Record bid for ${team.name}`}
                          onClick={() =>
                            runAction(`bid-${team._id}`, async () => {
                              await placeBid(auctionId, { teamId: team._id });
                              playBidSound();
                            })
                          }
                          style={{ borderLeftWidth: '4px', borderLeftColor: team.color || '#F5B301' }}
                          className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                            isLeading
                              ? 'border-[#22C55E] bg-[#22C55E]/10'
                              : disabled
                              ? 'cursor-not-allowed border-[#2B2B2B] bg-[#0A0A0A]/60 opacity-55'
                              : 'border-[#2B2B2B] bg-[#0A0A0A] hover:border-[#F5B301] hover:bg-[#F5B301]/5 active:scale-[0.99]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                    isOwnerOnline ? 'bg-[#22C55E]' : 'bg-[#A8A8A8]/40'
                                  }`}
                                  title={isOwnerOnline ? 'Owner online' : 'Owner offline'}
                                />
                                <p className="font-display text-2xl leading-none tracking-wide text-[#FFFFFF]">
                                  {team.name}
                                </p>
                              </div>
                              {(team.ownerName || team.captainName) && (
                                <p className="mt-1 text-[11px] text-[#A8A8A8]">
                                  Owner: {team.ownerName || '—'} | Cap: {team.captainName || '—'}
                                </p>
                              )}
                              <p className="mt-1 text-xs text-[#A8A8A8]">
                                Purse:{' '}
                                <span className="font-semibold text-[#F5B301]">
                                  {formatCurrency(team.purseRemaining)}
                                </span>{' '}
                                · Slots left: {team.slotsLeft}
                              </p>
                            </div>
                            <span
                              className={`rounded-lg px-2.5 py-1 font-display text-xl ${
                                isLeading
                                  ? 'bg-[#22C55E] text-[#0A0A0A]'
                                  : disabled
                                  ? 'bg-[#2B2B2B] text-[#A8A8A8]'
                                  : 'bg-[#F5B301] text-[#0A0A0A]'
                              }`}
                            >
                              {isLeading ? 'LEADING' : formatCurrency(snapshot.nextBidAmount)}
                            </span>
                          </div>

                          {!eligible && reason && (
                            <p className="mt-2 text-[11px] font-medium text-[#EF4444]">{reason}</p>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Bid Amount */}
                  <form
                    onSubmit={handleCustomBid}
                    className="mt-5 flex flex-col gap-3 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3.5 sm:flex-row sm:items-center"
                  >
                    <select
                      value={customTeamId}
                      onChange={(e) => setCustomTeamId(e.target.value)}
                      className="rounded-lg border border-[#2B2B2B] bg-[#161616] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
                    >
                      {teams.map((t) => (
                        <option key={t._id} value={t._id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={currentPlayer.basePrice}
                      step={100}
                      value={customAmount}
                      onChange={(e) => setCustomAmount(e.target.value)}
                      placeholder={`Custom amount (min ${leadingTeam ? (auction.liveState?.currentBid || 0) + 1 : currentPlayer.basePrice})`}
                      className="flex-1 rounded-lg border border-[#2B2B2B] bg-[#161616] px-3 py-2 text-sm text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isPaused || !customAmount || Boolean(busyAction)}
                      className="rounded-lg bg-[#F5B301] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:opacity-90 disabled:opacity-40"
                    >
                      Custom Bid
                    </button>
                  </form>
                </div>
              </div>

              {/* Right Column: Gavel Actions + Bid Audit Log */}
              <div className="space-y-6">
                <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5">
                  <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                    GAVEL DECISIONS
                  </h3>

                  <div className="mt-4 space-y-3">
                    <button
                      disabled={isPaused || !leadingTeam || Boolean(busyAction)}
                      onClick={() =>
                        runAction('sold', async () => {
                          await markSold(auctionId);
                          playSoldSound();
                        })
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#22C55E] py-4 font-display text-3xl tracking-wider text-[#0A0A0A] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-6 w-6" />
                      SOLD {leadingTeam ? `TO ${leadingTeam.shortName || leadingTeam.name}` : ''}
                    </button>

                    <button
                      disabled={isPaused || Boolean(busyAction)}
                      onClick={() => runAction('unsold', () => markUnsold(auctionId))}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#EF4444] py-3.5 font-display text-2xl tracking-wider text-[#FFFFFF] transition-opacity hover:opacity-90 disabled:opacity-40"
                    >
                      <XCircle className="h-5 w-5" />
                      UNSOLD
                    </button>

                    <button
                      disabled={isPaused || bids.length === 0 || Boolean(busyAction)}
                      onClick={() =>
                        runAction('undo', () => undoLastBid(auctionId), 'Last bid undone.')
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#EF4444]/60 bg-[#0A0A0A] py-3 text-sm font-bold text-[#EF4444] hover:bg-[#EF4444]/10 disabled:opacity-40"
                    >
                      <RotateCcw className="h-4 w-4" />
                      UNDO LAST BID
                    </button>
                  </div>
                </div>

                {/* Bid Audit Log */}
                <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <History className="h-4 w-4 text-[#F5B301]" />
                      <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                        BID HISTORY ({bids.length})
                      </h3>
                    </div>
                  </div>

                  <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
                    {bids.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#2B2B2B] bg-[#0A0A0A] p-5 text-center text-xs text-[#A8A8A8]">
                        No bids recorded yet for {currentPlayer.name}.
                      </p>
                    ) : (
                      bids.map((b, idx) => (
                        <div
                          key={b._id}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                            idx === 0
                              ? 'border-[#F5B301]/50 bg-[#F5B301]/10'
                              : 'border-[#2B2B2B] bg-[#0A0A0A]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: b.team?.color || '#F5B301' }}
                            />
                            <div>
                              <p className="text-sm font-semibold text-[#FFFFFF]">
                                {b.team?.name || 'Team'}
                              </p>
                              <p className="text-[10px] text-[#A8A8A8]">
                                {new Date(b.timestamp).toLocaleTimeString()}
                              </p>
                            </div>
                          </div>
                          <span className="font-display text-2xl text-[#F5B301]">
                            {formatCurrency(b.amount)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </AuctionLayout>
  );
}
