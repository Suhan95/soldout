import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  Tv,
  Maximize2,
  Minimize2,
  Copy,
  Users,
  Shield,
  History,
  Clock,
  Trophy,
  Download,
  FileSpreadsheet,
  Share2,
  Search,
  ChevronRight,
  Radio,
  ListChecks,
  AlertCircle,
  MessageCircle,
  X,
  Megaphone,
  Image as ImageIcon,
  Eye,
  Sparkles,
  KeyRound,
} from 'lucide-react';
import { useLiveStore } from '../store/liveStore';
import { useToastStore } from '../store/toastStore';
import { resolveMediaUrl } from '../api/client';
import { formatCurrency, formatDate } from '../utils/format';
import { downloadTeamCardPng } from '../utils/teamCardPng';
import StatusBadge from '../components/StatusBadge';
import AuctionWaitingScreen from '../components/AuctionWaitingScreen';
import SoldUnsoldOverlay from '../components/SoldUnsoldOverlay';
import TeamSquadPanel from '../components/TeamSquadPanel';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

function SpectatorSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <div className="h-24 animate-pulse rounded-2xl border border-[#2B2B2B] bg-[#161616]" />
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <div className="h-64 animate-pulse rounded-3xl border border-[#2B2B2B] bg-[#161616]" />
          <div className="h-48 animate-pulse rounded-2xl border border-[#2B2B2B] bg-[#161616]" />
        </div>
        <div className="h-96 animate-pulse rounded-2xl border border-[#2B2B2B] bg-[#161616]" />
      </div>
    </div>
  );
}

export default function SpectatorLivePage() {
  const { id: auctionId } = useParams();
  const toast = useToastStore();

  const [bigScreen, setBigScreen] = useState(false);
  const [activeTab, setActiveTab] = useState('stage'); // stage | teams | progress
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [dismissedAnnounceAt, setDismissedAnnounceAt] = useState('');

  // Progress tab state
  const [progressBucket, setProgressBucket] = useState('sold'); // sold | unsold | available | retained
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [progressSearch, setProgressSearch] = useState('');

  const {
    snapshot,
    loading,
    error,
    connected,
    announcement,
    publicViewerCount,
    reactions,
    sendReaction,
    clearAnnouncement,
    connectToAuction,
    disconnectFromAuction,
  } = useLiveStore();

  useEffect(() => {
    if (!auctionId) return;
    connectToAuction(auctionId, { role: 'spectator' });
    return () => disconnectFromAuction();
  }, [auctionId, connectToAuction, disconnectFromAuction]);

  const auction = snapshot?.auction;
  const pickedPlayer = snapshot?.pickedPlayer;
  const currentPlayer = snapshot?.currentPlayer;
  const leadingTeam = snapshot?.leadingTeam;
  const bids = snapshot?.bids || [];
  const teams = snapshot?.teams || [];
  const progress = snapshot?.progress || {};
  const upcomingPlayers = snapshot?.upcomingPlayers || [];
  const unsoldPlayers = snapshot?.unsoldPlayers || [];
  const soldPlayers = snapshot?.soldPlayers || snapshot?.recentSold || [];
  const retainedPlayers = snapshot?.retainedPlayers || [];

  const selectedTeam = useMemo(
    () => teams.find((t) => String(t._id) === String(selectedTeamId)) || null,
    [teams, selectedTeamId]
  );

  const allCategories = useMemo(() => {
    const set = new Set();
    [...soldPlayers, ...unsoldPlayers, ...upcomingPlayers, ...retainedPlayers].forEach((p) => {
      if (p?.category) set.add(p.category);
    });
    return Array.from(set);
  }, [soldPlayers, unsoldPlayers, upcomingPlayers, retainedPlayers]);

  const activeProgressList = useMemo(() => {
    const source =
      progressBucket === 'sold'
        ? soldPlayers
        : progressBucket === 'unsold'
        ? unsoldPlayers
        : progressBucket === 'retained'
        ? retainedPlayers
        : upcomingPlayers;

    return source.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (progressSearch.trim()) {
        const q = progressSearch.trim().toLowerCase();
        const matchName = p.name?.toLowerCase().includes(q);
        const matchTeam = p.soldTo?.name?.toLowerCase().includes(q);
        if (!matchName && !matchTeam) return false;
      }
      return true;
    });
  }, [
    progressBucket,
    soldPlayers,
    unsoldPlayers,
    retainedPlayers,
    upcomingPlayers,
    categoryFilter,
    progressSearch,
  ]);

  // Highlights for completed Results view
  const resultsHighlights = useMemo(() => {
    const sortedSold = [...soldPlayers].sort((a, b) => (b.soldPrice || 0) - (a.soldPrice || 0));
    const sortedRetained = [...retainedPlayers].sort(
      (a, b) => (b.soldPrice || 0) - (a.soldPrice || 0)
    );
    const mostExpensive = sortedSold[0] || sortedRetained[0] || null;
    const bestValueCandidates = sortedSold.filter((p) => (p.soldPrice ?? 0) > 0);
    const bestValueBuy =
      bestValueCandidates.length > 0
        ? [...bestValueCandidates].sort((a, b) => {
            const multA = a.basePrice > 0 ? a.soldPrice / a.basePrice : a.soldPrice;
            const multB = b.basePrice > 0 ? b.soldPrice / b.basePrice : b.soldPrice;
            if (multA !== multB) return multA - multB;
            return (b.soldPrice || 0) - (a.soldPrice || 0);
          })[0]
        : null;

    const teamsWithSpend = teams.map((t) => ({
      ...t,
      computedSpent:
        t.purseSpent !== null && t.purseSpent !== undefined
          ? Number(t.purseSpent)
          : Math.max(0, Number(auction?.purse || 0) - Number(t.purseRemaining || 0)),
    }));
    const biggestSpendingTeam =
      teamsWithSpend.length > 0
        ? [...teamsWithSpend].sort((a, b) => b.computedSpent - a.computedSpent)[0]
        : null;

    const totalSpent = teamsWithSpend.reduce((sum, t) => sum + t.computedSpent, 0);

    return {
      mostExpensive,
      bestValueBuy,
      biggestSpendingTeam,
      totalSold: progress.sold ?? soldPlayers.length,
      totalSpent,
      unsoldCount: progress.unsold ?? unsoldPlayers.length,
      peakViewers: Number(auction?.peakViewers || 0),
    };
  }, [soldPlayers, retainedPlayers, teams, auction?.purse, auction?.peakViewers, progress, unsoldPlayers.length]);

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';

  const copyLiveLink = () => {
    navigator.clipboard.writeText(shareUrl);
    toast.success('Copied spectator link!');
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `${auction?.name || 'Cricket Auction'} — Watch live & squads on SOLDOUT: ${shareUrl}`
  )}`;

  if (loading && !snapshot) {
    return <SpectatorSkeleton />;
  }

  if (error || !auction) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-2xl border border-[#EF4444]/40 bg-[#161616] p-8">
          <AlertCircle className="mx-auto h-10 w-10 text-[#EF4444]" />
          <p className="mt-3 font-display text-3xl text-[#FFFFFF]">AUCTION NOT FOUND</p>
          <p className="mt-2 text-sm text-[#A8A8A8]">{error || 'Invalid public auction link.'}</p>
          <Link
            to="/live"
            className="mt-6 inline-block rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A]"
          >
            Browse Public Auctions
          </Link>
        </div>
      </div>
    );
  }

  if (['draft', 'ready'].includes(auction.status)) {
    return <AuctionWaitingScreen auction={auction} roleLabel="Public Spectator Feed" />;
  }

  const isCompleted = auction.status === 'completed';
  const allPdfUrl = `${API_BASE_URL}/public/auctions/${auction._id}/export/pdf`;
  const excelUrl = `${API_BASE_URL}/public/auctions/${auction._id}/export/excel`;
  const activeAnnounceMsg = auction.announcement?.message;
  const announceStamp = auction.announcement?.updatedAt || activeAnnounceMsg;
  const showAnnouncementBanner = Boolean(activeAnnounceMsg && dismissedAnnounceAt !== announceStamp);

  // =========================================================================
  // COMPLETED -> RESULTS PAGE
  // =========================================================================
  if (isCompleted) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <TeamSquadPanel
          team={selectedTeam}
          auction={auction}
          open={Boolean(selectedTeam)}
          onClose={() => setSelectedTeamId(null)}
        />

        {/* Share Modal */}
        {shareOpen && (
          <div
            onClick={() => setShareOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/80 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-[#2B2B2B] bg-[#161616] p-6 text-center"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl text-[#FFFFFF]">SHARE RESULTS</h3>
                <button
                  onClick={() => setShareOpen(false)}
                  className="rounded-lg p-1 text-[#A8A8A8] hover:text-[#FFFFFF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mx-auto mt-4 inline-block rounded-2xl bg-[#FFFFFF] p-3">
                <QRCodeSVG value={shareUrl} size={160} />
              </div>
              <p className="mt-3 text-xs text-[#A8A8A8]">Scan QR code or share directly</p>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  onClick={copyLiveLink}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F5B301] px-3 py-2.5 text-xs font-bold text-[#0A0A0A]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Link
                </button>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/15 px-3 py-2.5 text-xs font-bold text-[#22C55E]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Completed Header */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F5B301]/40 bg-[#161616] p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-center gap-4">
            {auction.logo ? (
              <img
                src={resolveMediaUrl(auction.logo)}
                alt={auction.name}
                className="h-14 w-14 rounded-xl border border-[#2B2B2B] object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#F5B301] text-[#0A0A0A]">
                <Trophy className="h-7 w-7" />
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-3xl tracking-wide text-[#FFFFFF] sm:text-4xl">
                  {auction.name}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/40 bg-[#22C55E]/15 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-[#22C55E]">
                  Auction Completed
                </span>
              </div>
              <p className="mt-1 text-xs text-[#A8A8A8]">
                {formatDate(auction.date)} · Official Squads &amp; Auction Results
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={allPdfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B301] px-4 py-2.5 text-xs font-bold text-[#0A0A0A] hover:opacity-90"
            >
              <Download className="h-4 w-4" />
              Download all squads (PDF)
            </a>
            <a
              href={excelUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#22C55E]" />
              Download Excel (.xlsx)
            </a>
            <button
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
            >
              <Share2 className="h-4 w-4 text-[#F5B301]" />
              Share
            </button>
          </div>
        </div>

        {/* Highlights Row (Player of the Auction + Auction Summary) */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-[#F5B301]/45 bg-[#161616] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F5B301]">
              Most Expensive Player
            </p>
            {resultsHighlights.mostExpensive ? (
              <div className="mt-2 flex items-center gap-3">
                {resultsHighlights.mostExpensive.photo ? (
                  <img
                    src={resolveMediaUrl(resultsHighlights.mostExpensive.photo)}
                    alt={resultsHighlights.mostExpensive.name}
                    className="h-12 w-12 rounded-xl border border-[#2B2B2B] object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] font-display text-xl text-[#F5B301]">
                    {resultsHighlights.mostExpensive.name?.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#FFFFFF]">
                    {resultsHighlights.mostExpensive.name}
                  </p>
                  <p className="truncate text-xs text-[#A8A8A8]">
                    {resultsHighlights.mostExpensive.soldTo?.name || 'Retained'}
                  </p>
                  <p className="font-display text-2xl leading-none text-[#F5B301]">
                    {formatCurrency(resultsHighlights.mostExpensive.soldPrice)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#A8A8A8]">No signings recorded</p>
            )}
          </div>

          <div className="rounded-2xl border border-[#22C55E]/35 bg-[#161616] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#22C55E]">
              Best-Value Buy
            </p>
            {resultsHighlights.bestValueBuy ? (
              <div className="mt-2">
                <p className="truncate font-semibold text-[#FFFFFF]">
                  {resultsHighlights.bestValueBuy.name}
                </p>
                <p className="truncate text-xs text-[#A8A8A8]">
                  {resultsHighlights.bestValueBuy.soldTo?.name || '—'} · Base{' '}
                  {formatCurrency(resultsHighlights.bestValueBuy.basePrice)}
                </p>
                <p className="mt-1 font-display text-2xl leading-none text-[#22C55E]">
                  {formatCurrency(resultsHighlights.bestValueBuy.soldPrice)}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#A8A8A8]">No sold buys yet</p>
            )}
          </div>

          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A8A8A8]">
              Biggest-Spending Team
            </p>
            {resultsHighlights.biggestSpendingTeam ? (
              <div className="mt-2">
                <p className="truncate font-semibold text-[#FFFFFF]">
                  {resultsHighlights.biggestSpendingTeam.name}
                </p>
                <p className="font-display text-3xl text-[#F5B301]">
                  {formatCurrency(resultsHighlights.biggestSpendingTeam.computedSpent)}
                </p>
                <p className="text-[11px] text-[#A8A8A8]">
                  {resultsHighlights.biggestSpendingTeam.players?.length || 0} players signed
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#A8A8A8]">—</p>
            )}
          </div>

          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A8A8A8]">
              Players Sold &amp; Spend
            </p>
            <p className="mt-2 font-display text-4xl text-[#22C55E]">
              {resultsHighlights.totalSold}
            </p>
            <p className="mt-1 text-xs text-[#A8A8A8]">
              Total: {formatCurrency(resultsHighlights.totalSpent)} (+{retainedPlayers.length}{' '}
              retained)
            </p>
          </div>

          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A8A8A8]">
              Unsold {resultsHighlights.peakViewers > 0 ? '& Peak Viewers' : 'Players'}
            </p>
            <p className="mt-2 font-display text-4xl text-[#EF4444]">
              {resultsHighlights.unsoldCount}
            </p>
            <p className="mt-1 text-xs text-[#A8A8A8]">
              {resultsHighlights.peakViewers > 0
                ? `Peak Live Viewers: ${resultsHighlights.peakViewers}`
                : 'Final auction round'}
            </p>
          </div>
        </div>

        {/* Squad Summary Grid */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-3xl tracking-wide text-[#FFFFFF]">
              FINAL TEAM SQUADS
            </h2>
            <p className="text-xs text-[#A8A8A8]">Tap any team for search, filters &amp; details</p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {teams.map((team) => {
              const playersList = team.players || [];
              const spent =
                team.purseSpent !== null && team.purseSpent !== undefined
                  ? team.purseSpent
                  : Math.max(0, (auction.purse || 0) - (team.purseRemaining || 0));

              return (
                <div
                  key={team._id}
                  style={{ borderTopWidth: '4px', borderTopColor: team.color || '#F5B301' }}
                  className="flex flex-col justify-between rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {team.logo ? (
                          <img
                            src={resolveMediaUrl(team.logo)}
                            alt={team.name}
                            className="h-11 w-11 rounded-xl border border-[#2B2B2B] object-cover"
                          />
                        ) : (
                          <div
                            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] font-display text-lg"
                            style={{ color: team.color || '#F5B301' }}
                          >
                            {team.shortName || team.name?.slice(0, 3).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <h3 className="font-display text-2xl leading-none text-[#FFFFFF]">
                            {team.name}
                          </h3>
                          <p className="mt-1 text-xs text-[#A8A8A8]">
                            {playersList.length} / {auction.maxSquad} players
                          </p>
                          {(team.ownerName || team.captainName) && (
                            <p className="mt-0.5 text-[11px] text-[#A8A8A8]">
                              Owner: {team.ownerName || '—'} | Cap: {team.captainName || '—'}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3 text-xs">
                      <div>
                        <span className="text-[#A8A8A8]">Spent</span>
                        <p className="font-display text-xl text-[#F5B301]">{formatCurrency(spent)}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-[#A8A8A8]">Remaining</span>
                        <p className="font-display text-xl text-[#FFFFFF]">
                          {formatCurrency(team.purseRemaining)}
                        </p>
                      </div>
                    </div>

                    {/* Quick Squad List */}
                    <div className="mt-4 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                      {playersList.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-[#2B2B2B] bg-[#0A0A0A] py-5 text-center text-xs text-[#A8A8A8]">
                          No players bought yet
                        </p>
                      ) : (
                        playersList.map((p) => (
                          <div
                            key={p._id}
                            className="flex items-center justify-between rounded-lg border border-[#2B2B2B]/60 bg-[#0A0A0A] px-3 py-1.5 text-xs"
                          >
                            <div className="min-w-0 pr-2">
                              <span className="font-medium text-[#FFFFFF]">{p.name}</span>
                              <span className="ml-1.5 text-[11px] text-[#A8A8A8]">· {p.role}</span>
                            </div>
                            <span className="shrink-0 font-semibold text-[#F5B301]">
                              {formatCurrency(p.soldPrice ?? p.basePrice ?? 0)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-[#2B2B2B] pt-4">
                    <button
                      onClick={() => setSelectedTeamId(team._id)}
                      className="flex-1 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
                    >
                      View full squad
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadTeamCardPng({ team, auction })}
                      title="Download shareable PNG Team Card"
                      className="inline-flex items-center gap-1 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-[#F5B301] hover:border-[#F5B301]"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      PNG
                    </button>
                    <a
                      href={`${API_BASE_URL}/public/auctions/${auction._id}/export/pdf?team=${team._id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#F5B301] px-3 py-2 text-xs font-bold text-[#0A0A0A] hover:opacity-90"
                    >
                      <Download className="h-3.5 w-3.5" />
                      PDF
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // LIVE / PAUSED SPECTATOR VIEW
  // =========================================================================
  return (
    <div
      className={
        bigScreen
          ? 'dark fixed inset-0 z-40 overflow-y-auto bg-[#0A0A0A] p-6 text-[#FFFFFF] sm:p-10'
          : 'mx-auto max-w-7xl px-4 py-6 sm:px-6'
      }
    >
      <SoldUnsoldOverlay announcement={announcement} onDismiss={clearAnnouncement} />
      <TeamSquadPanel
        team={selectedTeam}
        auction={auction}
        open={Boolean(selectedTeam)}
        onClose={() => setSelectedTeamId(null)}
      />

      {/* Floating Spectator Reactions Overlay */}
      <div className="pointer-events-none fixed right-6 bottom-20 z-40 flex flex-col items-end gap-2">
        {reactions.map((r) => (
          <motion.div
            key={r.id}
            initial={{ opacity: 0, y: 24, scale: 0.6 }}
            animate={{ opacity: 1, y: -40, scale: 1.25 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.8 }}
            className="text-3xl drop-shadow-lg sm:text-4xl"
          >
            {r.emoji}
          </motion.div>
        ))}
      </div>

      {/* Organizer Announcement Banner */}
      {showAnnouncementBanner && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#F5B301]/55 bg-[#F5B301]/10 px-5 py-3">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#F5B301]">
            <Megaphone className="h-4 w-4 shrink-0" />
            <span>{activeAnnounceMsg}</span>
          </div>
          <button
            onClick={() => setDismissedAnnounceAt(announceStamp)}
            className="rounded-lg p-1 text-[#F5B301]/80 hover:text-[#FFFFFF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Share Modal */}
      {shareOpen && (
        <div
          onClick={() => setShareOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[#2B2B2B] bg-[#161616] p-6 text-center"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl text-[#FFFFFF]">SHARE LIVE VIEW</h3>
              <button
                onClick={() => setShareOpen(false)}
                className="rounded-lg p-1 text-[#A8A8A8] hover:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mx-auto mt-4 inline-block rounded-2xl bg-[#FFFFFF] p-3">
              <QRCodeSVG value={shareUrl} size={160} />
            </div>
            <p className="mt-3 text-xs text-[#A8A8A8]">Scan QR code on a phone to follow live</p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                onClick={copyLiveLink}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F5B301] px-3 py-2.5 text-xs font-bold text-[#0A0A0A]"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </button>
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/15 px-3 py-2.5 text-xs font-bold text-[#22C55E]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Top Broadcast Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4 sm:p-5">
        <div className="flex items-center gap-3">
          {auction.logo ? (
            <img
              src={resolveMediaUrl(auction.logo)}
              alt={auction.name}
              className="h-12 w-12 rounded-xl border border-[#2B2B2B] object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5B301] text-[#0A0A0A]">
              <Tv className="h-6 w-6" />
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-3xl tracking-wide text-[#FFFFFF]">{auction.name}</h1>
              <StatusBadge status={auction.status} />
            </div>
            <p className="text-xs text-[#A8A8A8]">
              Sold: <strong className="text-[#22C55E]">{progress.sold ?? 0}</strong> · Unsold:{' '}
              <strong className="text-[#EF4444]">{progress.unsold ?? 0}</strong> · Remaining:{' '}
              <strong className="text-[#F5B301]">{progress.available ?? 0}</strong>
              {!bigScreen && (
                <>
                  {' '}
                  ·{' '}
                  <Link
                    to="/join"
                    className="inline-flex items-center gap-1 font-semibold text-[#F5B301] hover:underline"
                  >
                    <KeyRound className="h-3 w-3" />
                    Team owner? Join here
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {auction.settings?.showViewerCountPublicly && publicViewerCount !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-1 text-xs font-semibold text-[#FFFFFF]">
              <Eye className="h-3.5 w-3.5 text-[#F5B301]" />
              {publicViewerCount} watching
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              connected
                ? 'border border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                : 'border border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]'
            }`}
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
            {connected ? 'Live' : 'Reconnecting'}
          </span>
          <button
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
          >
            <Share2 className="h-3.5 w-3.5 text-[#F5B301]" />
            Share / QR
          </button>
          <button
            onClick={() => setBigScreen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B301] px-3.5 py-2 text-xs font-bold text-[#0A0A0A]"
          >
            {bigScreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {bigScreen ? 'Exit Big Screen' : 'Big Screen Mode'}
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      {!bigScreen && (
        <div className="mt-5 flex overflow-x-auto border-b border-[#2B2B2B]">
          {[
            { id: 'stage', label: 'Live Stage', icon: Radio },
            { id: 'teams', label: `Teams (${teams.length})`, icon: Shield },
            { id: 'progress', label: 'Auction Progress', icon: ListChecks },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[#F5B301] text-[#F5B301]'
                    : 'border-transparent text-[#A8A8A8] hover:text-[#FFFFFF]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 1: LIVE STAGE (or Big Screen Mode) */}
      {(activeTab === 'stage' || bigScreen) && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-6">
            {currentPlayer ? (
              <div className="gold-border-glow rounded-3xl border border-[#F5B301]/55 bg-[#161616] p-6 sm:p-8">
                <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-5">
                    {currentPlayer.photo ? (
                      <img
                        src={resolveMediaUrl(currentPlayer.photo)}
                        alt={currentPlayer.name}
                        className={`${bigScreen ? 'h-36 w-36' : 'h-28 w-28'} rounded-2xl border border-[#2B2B2B] object-cover`}
                      />
                    ) : (
                      <div
                        className={`${bigScreen ? 'h-36 w-36 text-5xl' : 'h-28 w-28 text-4xl'} flex items-center justify-center rounded-2xl border border-[#F5B301]/40 bg-[#0A0A0A] font-display text-[#F5B301]`}
                      >
                        {currentPlayer.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#22C55E]/15 px-3 py-1 text-xs font-bold uppercase text-[#22C55E]">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[#22C55E]" />
                        On The Block
                      </span>
                      <h2
                        className={`mt-2 font-display tracking-wider text-[#FFFFFF] ${
                          bigScreen ? 'text-6xl' : 'text-4xl sm:text-5xl'
                        }`}
                      >
                        {currentPlayer.name}
                      </h2>
                      <p className={`mt-1 text-[#A8A8A8] ${bigScreen ? 'text-lg' : 'text-sm'}`}>
                        {currentPlayer.role} · {currentPlayer.category} · Age {currentPlayer.age}
                      </p>
                      <p className={`mt-1 text-[#A8A8A8] ${bigScreen ? 'text-base' : 'text-xs'}`}>
                        Base Price: {formatCurrency(currentPlayer.basePrice)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#2B2B2B] bg-[#0A0A0A] px-6 py-4 text-right">
                    <p className="text-xs uppercase tracking-wider text-[#A8A8A8]">
                      {leadingTeam ? 'Current Bid' : 'Base Price'}
                    </p>
                    <motion.p
                      key={auction.liveState?.currentBid}
                      initial={{ scale: 1.14 }}
                      animate={{ scale: 1 }}
                      className={`font-display text-[#F5B301] gold-glow ${
                        bigScreen ? 'text-7xl' : 'text-5xl sm:text-6xl'
                      }`}
                    >
                      {formatCurrency(auction.liveState?.currentBid ?? currentPlayer.basePrice)}
                    </motion.p>
                    <p className={`mt-1 font-bold text-[#FFFFFF] ${bigScreen ? 'text-2xl' : 'text-base'}`}>
                      {leadingTeam ? leadingTeam.name : 'Bidding open at base price'}
                    </p>
                  </div>
                </div>
              </div>
            ) : pickedPlayer ? (
              <div className="rounded-3xl border border-[#F5B301]/40 bg-[#161616] p-10 text-center">
                <span className="rounded-full bg-[#F5B301]/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#F5B301]">
                  Coming Up Next
                </span>
                <h2
                  className={`mt-4 font-display text-[#FFFFFF] ${
                    bigScreen ? 'text-6xl' : 'text-5xl'
                  }`}
                >
                  {pickedPlayer.name}
                </h2>
                <p className={`mt-2 text-[#A8A8A8] ${bigScreen ? 'text-xl' : 'text-sm'}`}>
                  {pickedPlayer.role} · {pickedPlayer.category} · Base{' '}
                  {formatCurrency(pickedPlayer.basePrice)}
                </p>
              </div>
            ) : (
              <div className="rounded-3xl border border-[#2B2B2B] bg-[#161616] p-12 text-center">
                <Clock className="mx-auto h-12 w-12 text-[#F5B301]" />
                <h2 className="mt-4 font-display text-4xl text-[#FFFFFF]">
                  PREPARING NEXT PLAYER
                </h2>
                <p className="mt-2 text-sm text-[#A8A8A8]">
                  The auctioneer will present the next player shortly.
                </p>
              </div>
            )}

            {/* Bid Ticker + Spectator Reactions */}
            {auction.settings?.allowReactions !== false && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B2B2B] bg-[#161616] px-4 py-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A8A8A8]">
                  <Sparkles className="h-3.5 w-3.5 text-[#F5B301]" />
                  Live Cheer Reactions
                </span>
                <div className="flex items-center gap-2">
                  {['👏', '🔥', '🏏', '💰'].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => sendReaction(auction._id, emoji)}
                      className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-1.5 text-lg transition-transform hover:scale-110 hover:border-[#F5B301] active:scale-95"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Bid Ticker */}
            <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#F5B301]" />
                <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                  LIVE BID TICKER
                </h3>
              </div>
              {bids.length === 0 ? (
                <p className="mt-3 text-xs text-[#A8A8A8]">
                  No bids recorded for the active round yet.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {bids.slice(0, 8).map((b, idx) => (
                    <div
                      key={b._id}
                      className={`flex items-center justify-between rounded-xl border px-4 py-2.5 ${
                        idx === 0
                          ? 'border-[#F5B301]/50 bg-[#F5B301]/10'
                          : 'border-[#2B2B2B] bg-[#0A0A0A]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: b.team?.color || '#F5B301' }}
                        />
                        <span className={`font-semibold text-[#FFFFFF] ${bigScreen ? 'text-lg' : 'text-sm'}`}>
                          {b.team?.name}
                        </span>
                      </div>
                      <span
                        className={`font-display text-[#F5B301] ${
                          bigScreen ? 'text-3xl' : 'text-2xl'
                        }`}
                      >
                        {formatCurrency(b.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Interactive Franchise Standings Sidebar */}
          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#F5B301]" />
                <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                  FRANCHISE STANDINGS
                </h3>
              </div>
              <span className="text-[11px] text-[#A8A8A8]">Tap to view squad</span>
            </div>
            <div className="mt-4 space-y-3">
              {teams.map((team) => {
                const isLeading = leadingTeam && String(leadingTeam._id) === String(team._id);
                return (
                  <button
                    key={team._id}
                    type="button"
                    onClick={() => setSelectedTeamId(team._id)}
                    style={{ borderLeftWidth: '4px', borderLeftColor: team.color || '#F5B301' }}
                    className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                      isLeading
                        ? 'border-[#F5B301] bg-[#F5B301]/10'
                        : 'border-[#2B2B2B] bg-[#0A0A0A] hover:border-[#F5B301]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-display text-2xl leading-none text-[#FFFFFF]">
                            {team.name}
                          </p>
                          {isLeading && (
                            <span className="rounded-full bg-[#F5B301] px-2 py-0.5 text-[10px] font-bold uppercase text-[#0A0A0A]">
                              Leading
                            </span>
                          )}
                        </div>
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#A8A8A8]">
                          <Users className="h-3.5 w-3.5 text-[#F5B301]" />
                          {team.players?.length || 0} / {auction.maxSquad} players
                        </p>
                        {(team.ownerName || team.captainName) && (
                          <p className="mt-0.5 text-[11px] text-[#A8A8A8]">
                            Owner: {team.ownerName || '—'} | Cap: {team.captainName || '—'}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Purse</p>
                        <p className="font-display text-2xl text-[#F5B301]">
                          {formatCurrency(team.purseRemaining)}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TEAMS & SQUADS */}
      {!bigScreen && activeTab === 'teams' && (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((team) => {
            const isLeading = leadingTeam && String(leadingTeam._id) === String(team._id);
            const spent =
              team.purseSpent !== null && team.purseSpent !== undefined
                ? team.purseSpent
                : Math.max(0, (auction.purse || 0) - (team.purseRemaining || 0));
            const rb = team.roleBalance || {
              Batsman: 0,
              Bowler: 0,
              'All-rounder': 0,
              Wicketkeeper: 0,
            };

            return (
              <button
                key={team._id}
                type="button"
                onClick={() => setSelectedTeamId(team._id)}
                className={`group flex flex-col justify-between rounded-2xl border bg-[#161616] p-5 text-left transition-all ${
                  isLeading
                    ? 'gold-border-glow border-[#F5B301]'
                    : 'border-[#2B2B2B] hover:border-[#F5B301]/60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {team.logo ? (
                        <img
                          src={resolveMediaUrl(team.logo)}
                          alt={team.name}
                          className="h-12 w-12 rounded-xl border border-[#2B2B2B] object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] font-display text-xl"
                          style={{ color: team.color || '#F5B301' }}
                        >
                          {team.shortName || team.name?.slice(0, 3).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <h3 className="font-display text-2xl leading-none text-[#FFFFFF]">
                          {team.name}
                        </h3>
                        <p className="mt-1 text-xs text-[#A8A8A8]">
                          {team.players?.length || 0} / {auction.maxSquad} Squad
                        </p>
                        {(team.ownerName || team.captainName) && (
                          <p className="mt-0.5 text-[11px] text-[#A8A8A8]">
                            Owner: {team.ownerName || '—'} | Cap: {team.captainName || '—'}
                          </p>
                        )}
                      </div>
                    </div>
                    {isLeading && (
                      <span className="rounded-full bg-[#F5B301] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#0A0A0A]">
                        Leading
                      </span>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">
                        Purse Spent
                      </p>
                      <p className="font-display text-2xl text-[#F5B301]">{formatCurrency(spent)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">
                        Remaining
                      </p>
                      <p className="font-display text-2xl text-[#FFFFFF]">
                        {formatCurrency(team.purseRemaining)}
                      </p>
                    </div>
                  </div>

                  {/* Role Breakdown */}
                  <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
                    {[
                      { label: 'BAT', count: rb.Batsman || 0 },
                      { label: 'BWL', count: rb.Bowler || 0 },
                      { label: 'AR', count: rb['All-rounder'] || 0 },
                      { label: 'WK', count: rb.Wicketkeeper || 0 },
                    ].map((r) => (
                      <div
                        key={r.label}
                        className="rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] py-1.5"
                      >
                        <p className="text-[10px] text-[#A8A8A8]">{r.label}</p>
                        <p className="font-display text-lg leading-none text-[#FFFFFF]">
                          {r.count}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#2B2B2B] pt-3 text-xs font-semibold text-[#F5B301]">
                  <span>View full squad ({team.players?.length || 0})</span>
                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 3: AUCTION PROGRESS */}
      {!bigScreen && activeTab === 'progress' && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'sold', label: `Sold (${soldPlayers.length})`, tone: 'green' },
                { id: 'unsold', label: `Unsold (${unsoldPlayers.length})`, tone: 'red' },
                { id: 'available', label: `Remaining (${upcomingPlayers.length})`, tone: 'gold' },
                { id: 'retained', label: `Retained (${retainedPlayers.length})`, tone: 'neutral' },
              ].map((b) => {
                const active = progressBucket === b.id;
                return (
                  <button
                    key={b.id}
                    onClick={() => setProgressBucket(b.id)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                      active
                        ? 'border-[#F5B301] bg-[#F5B301] text-[#0A0A0A]'
                        : 'border-[#2B2B2B] bg-[#0A0A0A] text-[#A8A8A8] hover:text-[#FFFFFF]'
                    }`}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#A8A8A8]" />
                <input
                  type="text"
                  value={progressSearch}
                  onChange={(e) => setProgressSearch(e.target.value)}
                  placeholder="Search player or team..."
                  className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] py-2 pr-3 pl-8 text-xs text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              >
                <option value="all">All Categories</option>
                {allCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeProgressList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#2B2B2B] bg-[#161616] py-12 text-center text-sm text-[#A8A8A8]">
              No players in this list for the selected category/search.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activeProgressList.map((player) => (
                <div
                  key={player._id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {player.photo ? (
                      <img
                        src={resolveMediaUrl(player.photo)}
                        alt={player.name}
                        className="h-12 w-12 shrink-0 rounded-xl border border-[#2B2B2B] object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] font-display text-lg text-[#F5B301]">
                        {player.name?.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#FFFFFF]">{player.name}</p>
                      <p className="text-xs text-[#A8A8A8]">
                        {player.role} · {player.category}
                      </p>
                      {player.soldTo?.name && (
                        <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFFFFF]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: player.soldTo.color || '#F5B301' }}
                          />
                          {player.soldTo.name}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-display text-2xl leading-none text-[#F5B301]">
                      {formatCurrency(player.soldPrice ?? player.basePrice ?? 0)}
                    </p>
                    <p className="mt-1 text-[10px] uppercase tracking-wider text-[#A8A8A8]">
                      {progressBucket === 'sold' || progressBucket === 'retained'
                        ? 'Final Price'
                        : 'Base Price'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
