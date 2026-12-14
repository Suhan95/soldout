import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Shield,
  Users,
  EyeOff,
  Clock,
  History,
  Star,
  Megaphone,
  Volume2,
  VolumeX,
  WifiOff,
  CheckCircle2,
  X,
  KeyRound,
} from 'lucide-react';
import { useLiveStore } from '../store/liveStore';
import { resolveMediaUrl } from '../api/client';
import { formatCurrency } from '../utils/format';
import {
  isSoundMuted,
  setSoundMuted,
  playBidSound,
  playSoldSound,
  triggerHaptic,
} from '../utils/sound';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';
import AuctionWaitingScreen from '../components/AuctionWaitingScreen';
import SoldUnsoldOverlay from '../components/SoldUnsoldOverlay';
import TeamSquadPanel from '../components/TeamSquadPanel';

export default function OwnerDashboardPage() {
  const { auctionId, teamId } = useParams();
  const {
    snapshot,
    loading,
    error,
    connected,
    announcement,
    ownerRemovedReason,
    clearAnnouncement,
    connectToAuction,
    disconnectFromAuction,
  } = useLiveStore();

  const shortlistKey = `soldout_shortlist_${auctionId}_${teamId}`;
  const [shortlist, setShortlist] = useState(() => {
    try {
      const raw = localStorage.getItem(shortlistKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [starredOnly, setStarredOnly] = useState(false);
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [dismissedAnnouncementAt, setDismissedAnnouncementAt] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState(null);

  const prevBidRef = useRef(null);
  const prevSoldIdRef = useRef(null);

  const ownerSession = useMemo(() => {
    try {
      const raw = localStorage.getItem('soldout_owner_session');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const ownerToken =
    ownerSession &&
    String(ownerSession.auctionId) === String(auctionId) &&
    String(ownerSession.teamId) === String(teamId)
      ? ownerSession.ownerToken
      : '';

  useEffect(() => {
    if (!auctionId || !teamId) return;
    if (!ownerToken) return;
    connectToAuction(auctionId, { role: 'owner', viewerTeamId: teamId, ownerToken });
    return () => disconnectFromAuction();
  }, [auctionId, teamId, ownerToken, connectToAuction, disconnectFromAuction]);

  const toggleStar = (playerId) => {
    setShortlist((prev) => {
      const next = prev.includes(playerId)
        ? prev.filter((id) => id !== playerId)
        : [...prev, playerId];
      localStorage.setItem(shortlistKey, JSON.stringify(next));
      return next;
    });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  // Play sound & vibrate on live bid updates and SOLD announcements
  useEffect(() => {
    const bidVal = snapshot?.auction?.liveState?.currentBid;
    const hasLead = Boolean(snapshot?.leadingTeam);
    if (hasLead && bidVal !== undefined && bidVal !== prevBidRef.current) {
      if (prevBidRef.current !== null) {
        playBidSound();
      }
      prevBidRef.current = bidVal;
    } else if (!hasLead) {
      prevBidRef.current = null;
    }
  }, [snapshot?.auction?.liveState?.currentBid, snapshot?.leadingTeam]);

  useEffect(() => {
    if (announcement?.type === 'sold' && announcement?.player?._id !== prevSoldIdRef.current) {
      prevSoldIdRef.current = announcement.player._id;
      playSoldSound();
      triggerHaptic([110, 50, 120]);
    }
  }, [announcement]);

  if (!ownerToken || ownerRemovedReason) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-2xl border border-[#EF4444]/40 bg-[#161616] p-8">
          <p className="font-display text-3xl text-[#FFFFFF]">
            {ownerRemovedReason ? 'OWNER SESSION ENDED' : 'ORGANIZER APPROVAL REQUIRED'}
          </p>
          <p className="mt-2 text-sm text-[#A8A8A8]">
            {ownerRemovedReason ||
              'You need an approved pass-key session from the organizer to access this team dashboard.'}
          </p>
          <Link
            to="/join"
            className="mt-6 inline-block rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A]"
          >
            Join With Pass Key
          </Link>
        </div>
      </div>
    );
  }

  if (loading && !snapshot) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12">
        <LoadingSpinner label="Connecting to team owner desk..." />
      </div>
    );
  }

  if (error || !snapshot?.auction) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-2xl border border-[#EF4444]/40 bg-[#161616] p-8">
          <p className="font-display text-3xl text-[#FFFFFF]">UNABLE TO ACCESS DASHBOARD</p>
          <p className="mt-2 text-sm text-[#A8A8A8]">{error || 'Auction not found.'}</p>
          <Link
            to="/join"
            className="mt-6 inline-block rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A]"
          >
            Rejoin With Pass Key
          </Link>
        </div>
      </div>
    );
  }

  const { auction, pickedPlayer, currentPlayer, leadingTeam, bids, teams, upcomingPlayers } =
    snapshot;
  const myTeam = teams.find((t) => String(t._id) === String(teamId));
  const selectedTeam = teams.find((t) => String(t._id) === String(selectedTeamId)) || null;

  const activeAnnouncement = auction.announcement?.message;
  const announcementStamp = auction.announcement?.updatedAt || activeAnnouncement;
  const showAnnouncement = Boolean(activeAnnouncement && dismissedAnnouncementAt !== announcementStamp);

  const isCurrentShortlisted = Boolean(currentPlayer && shortlist.includes(currentPlayer._id));
  const isPickedShortlisted = Boolean(pickedPlayer && shortlist.includes(pickedPlayer._id));

  if (['draft', 'ready'].includes(auction.status)) {
    return (
      <AuctionWaitingScreen
        auction={auction}
        roleLabel={`Owner Desk · ${myTeam?.name || 'Team'}`}
        extraInfo={
          myTeam && (
            <div className="mt-5 space-y-3">
              {showAnnouncement && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F5B301]/50 bg-[#F5B301]/10 px-4 py-2.5 text-left text-xs text-[#F5B301]">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <Megaphone className="h-4 w-4 shrink-0" />
                    {activeAnnouncement}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-3 text-left">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#A8A8A8]">
                    Your Franchise
                  </p>
                  <p className="font-display text-2xl text-[#FFFFFF]">{myTeam.name}</p>
                  <p className="text-xs text-[#A8A8A8]">
                    Owner: {myTeam.ownerName || '—'} | Captain: {myTeam.captainName || '—'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider text-[#A8A8A8]">Purse</p>
                  <p className="font-display text-2xl text-[#F5B301]">
                    {formatCurrency(myTeam.purseRemaining)}
                  </p>
                </div>
              </div>
            </div>
          )
        }
      />
    );
  }

  const otherTeams = teams.filter((t) => String(t._id) !== String(teamId));
  const visibleUpcoming = starredOnly
    ? upcomingPlayers.filter((p) => shortlist.includes(p._id))
    : upcomingPlayers;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <SoldUnsoldOverlay announcement={announcement} onDismiss={clearAnnouncement} />
      <TeamSquadPanel
        team={selectedTeam}
        auction={auction}
        open={Boolean(selectedTeam)}
        onClose={() => setSelectedTeamId(null)}
      />

      {/* Offline / Reconnect Banner */}
      {!connected && (
        <div className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/15 px-4 py-2.5 text-xs font-semibold text-[#EF4444]">
          <WifiOff className="h-4 w-4" />
          Connection lost — reconnecting automatically to sync latest bids...
        </div>
      )}

      {/* Organizer Announcement Banner */}
      {showAnnouncement && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#F5B301]/55 bg-[#F5B301]/10 px-5 py-3">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#F5B301]">
            <Megaphone className="h-4 w-4 shrink-0" />
            <span>{activeAnnouncement}</span>
          </div>
          <button
            onClick={() => setDismissedAnnouncementAt(announcementStamp)}
            className="rounded-lg p-1 text-[#F5B301]/80 hover:text-[#FFFFFF]"
            title="Dismiss announcement"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5"
        style={{ borderTopWidth: '4px', borderTopColor: myTeam?.color || '#F5B301' }}
      >
        <div className="flex items-center gap-3.5">
          {myTeam?.logo ? (
            <img
              src={resolveMediaUrl(myTeam.logo)}
              alt={myTeam.name}
              className="h-14 w-14 rounded-xl border border-[#2B2B2B] object-cover"
            />
          ) : (
            <div
              className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] font-display text-2xl"
              style={{ color: myTeam?.color || '#F5B301' }}
            >
              {myTeam?.shortName || 'TEAM'}
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-3xl tracking-wide text-[#FFFFFF]">
                {myTeam?.name || 'OWNER DASHBOARD'}
              </h1>
              <StatusBadge status={auction.status} />
            </div>
            <p className="text-xs text-[#A8A8A8]">
              Owner: <strong className="text-[#FFFFFF]">{myTeam?.ownerName || '—'}</strong> |
              Captain: <strong className="text-[#FFFFFF]">{myTeam?.captainName || '—'}</strong>
            </p>
            <p className="mt-0.5 text-[11px] text-[#A8A8A8]">
              {auction.name} · Read-only owner desk (raise your hand offline to bid)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/join"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#F5B301]" />
            Join Auction
          </Link>
          <button
            onClick={toggleMute}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
            title={muted ? 'Unmute sounds & haptics' : 'Mute sounds & haptics'}
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-[#EF4444]" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#F5B301]" />
            )}
            {muted ? 'Muted' : 'Sound On'}
          </button>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              connected
                ? 'border border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                : 'border border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {connected ? "I'm connected" : 'Offline'}
          </span>
        </div>
      </div>

      {/* Own Team Stats */}
      {myTeam && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
            <p className="text-xs uppercase tracking-wider text-[#A8A8A8]">Purse Remaining</p>
            <p className="mt-1 font-display text-3xl text-[#F5B301]">
              {formatCurrency(myTeam.purseRemaining)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
            <p className="text-xs uppercase tracking-wider text-[#A8A8A8]">Max Affordable Bid</p>
            <p className="mt-1 font-display text-3xl text-[#FFFFFF]">
              {formatCurrency(myTeam.maxAffordableBid)}
            </p>
            <p className="text-[11px] text-[#A8A8A8]">
              Reserve: {formatCurrency(myTeam.reserveRequired)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
            <p className="text-xs uppercase tracking-wider text-[#A8A8A8]">Squad &amp; Slots</p>
            <p className="mt-1 font-display text-3xl text-[#FFFFFF]">
              {myTeam.players?.length ?? 0} / {auction.maxSquad}
            </p>
            <p className="text-[11px] text-[#A8A8A8]">{myTeam.slotsLeft} slots left</p>
          </div>
          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
            <p className="text-xs uppercase tracking-wider text-[#A8A8A8]">Role Balance</p>
            <div className="mt-1.5 grid grid-cols-2 gap-x-2 text-xs text-[#A8A8A8]">
              <span>
                BAT: <strong className="text-[#FFFFFF]">{myTeam.roleBalance?.Batsman || 0}</strong>
              </span>
              <span>
                BOWL: <strong className="text-[#FFFFFF]">{myTeam.roleBalance?.Bowler || 0}</strong>
              </span>
              <span>
                AR:{' '}
                <strong className="text-[#FFFFFF]">
                  {myTeam.roleBalance?.['All-rounder'] || 0}
                </strong>
              </span>
              <span>
                WK:{' '}
                <strong className="text-[#FFFFFF]">
                  {myTeam.roleBalance?.Wicketkeeper || 0}
                </strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Main Live Stage + Squads */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {/* Live Player Card */}
          {currentPlayer ? (
            <div
              className={`gold-border-glow rounded-2xl border bg-[#161616] p-6 ${
                isCurrentShortlisted ? 'border-[#F5B301]' : 'border-[#F5B301]/50'
              }`}
            >
              {isCurrentShortlisted && (
                <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-[#F5B301] px-3 py-1 text-xs font-bold uppercase text-[#0A0A0A]">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  Shortlisted Target On Block!
                </div>
              )}

              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  {currentPlayer.photo ? (
                    <img
                      src={resolveMediaUrl(currentPlayer.photo)}
                      alt={currentPlayer.name}
                      className="h-24 w-24 rounded-2xl border border-[#2B2B2B] object-cover"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-2xl border border-[#F5B301]/40 bg-[#0A0A0A] font-display text-4xl text-[#F5B301]">
                      {currentPlayer.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#22C55E]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#22C55E]">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22C55E]" />
                      Live Bidding
                    </span>
                    <h2 className="mt-1.5 font-display text-4xl tracking-wide text-[#FFFFFF]">
                      {currentPlayer.name}
                    </h2>
                    <p className="text-xs text-[#A8A8A8]">
                      {currentPlayer.role} · {currentPlayer.category} · Age {currentPlayer.age}
                    </p>
                    <p className="mt-0.5 text-xs text-[#A8A8A8]">
                      Base Price: {formatCurrency(currentPlayer.basePrice)}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#2B2B2B] bg-[#0A0A0A] px-5 py-3 text-right">
                  <p className="text-[11px] uppercase tracking-wider text-[#A8A8A8]">
                    {leadingTeam ? 'Current Bid' : 'Base Price'}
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

              {bids.length > 0 && (
                <div className="mt-5 border-t border-[#2B2B2B] pt-4">
                  <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#A8A8A8]">
                    <History className="h-3.5 w-3.5 text-[#F5B301]" />
                    Bid Ticker
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {bids.slice(0, 6).map((b, i) => (
                      <span
                        key={b._id}
                        className={`rounded-lg border px-3 py-1 text-xs ${
                          i === 0
                            ? 'border-[#F5B301] bg-[#F5B301]/15 font-bold text-[#FFFFFF]'
                            : 'border-[#2B2B2B] bg-[#0A0A0A] text-[#A8A8A8]'
                        }`}
                      >
                        {b.team?.shortName || b.team?.name}: {formatCurrency(b.amount)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : pickedPlayer ? (
            <div className="rounded-2xl border border-[#F5B301]/40 bg-[#161616] p-8 text-center">
              {isPickedShortlisted && (
                <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#F5B301] px-3 py-1 text-xs font-bold uppercase text-[#0A0A0A]">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  Shortlisted Player Coming Up!
                </div>
              )}
              <div>
                <span className="rounded-full bg-[#F5B301]/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#F5B301]">
                  Up Next
                </span>
              </div>
              <h2 className="mt-3 font-display text-4xl text-[#FFFFFF]">{pickedPlayer.name}</h2>
              <p className="mt-1 text-sm text-[#A8A8A8]">
                {pickedPlayer.role} · {pickedPlayer.category} · Base{' '}
                {formatCurrency(pickedPlayer.basePrice)}
              </p>
              <p className="mt-3 text-xs text-[#A8A8A8]">
                Organizer is about to open bidding...
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-10 text-center">
              <Clock className="mx-auto h-10 w-10 text-[#F5B301]" />
              <h2 className="mt-3 font-display text-3xl text-[#FFFFFF]">
                {auction.status === 'completed' ? 'AUCTION COMPLETED' : 'WAITING FOR NEXT PLAYER'}
              </h2>
              <p className="mt-1 text-sm text-[#A8A8A8]">
                {auction.status === 'completed'
                  ? 'Final squads are ready below.'
                  : 'The organizer is selecting the next player from the pool.'}
              </p>
            </div>
          )}

          {/* Own Squad List */}
          {myTeam && (
            <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#F5B301]" />
                <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                  YOUR SQUAD ({myTeam.players?.length || 0})
                </h3>
              </div>
              {myTeam.players?.length ? (
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {myTeam.players.map((p) => (
                    <div
                      key={p._id}
                      className="flex items-center justify-between rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#FFFFFF]">{p.name}</p>
                        <p className="text-xs text-[#A8A8A8]">
                          {p.role} · {p.status === 'retained' ? 'Retained' : 'Bought'}
                        </p>
                      </div>
                      <span className="font-display text-xl text-[#F5B301]">
                        {formatCurrency(p.soldPrice ?? p.basePrice)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-[#A8A8A8]">No players acquired yet.</p>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Other Teams + Upcoming Players with Shortlist */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#F5B301]" />
                <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                  OTHER FRANCHISES
                </h3>
              </div>
              {auction.settings?.showOtherTeamPurses === false && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[#A8A8A8]">
                  <EyeOff className="h-3 w-3" /> Purses hidden
                </span>
              )}
            </div>
            <div className="mt-3 space-y-2">
              {otherTeams.map((t) => (
                <button
                  key={t._id}
                  type="button"
                  onClick={() => !t.purseHidden && setSelectedTeamId(t._id)}
                  style={{ borderLeftWidth: '3px', borderLeftColor: t.color || '#F5B301' }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-left hover:border-[#F5B301]/50"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-sm font-semibold text-[#FFFFFF]">{t.name}</p>
                    <p className="truncate text-[11px] text-[#A8A8A8]">
                      Owner: {t.ownerName || '—'} · Cap: {t.captainName || '—'} ·{' '}
                      {t.players?.length || 0}/{auction.maxSquad}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    {t.purseHidden ? (
                      <span className="text-xs text-[#A8A8A8]">Hidden</span>
                    ) : (
                      <span className="font-display text-xl text-[#F5B301]">
                        {formatCurrency(t.purseRemaining)}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                UPCOMING POOL ({upcomingPlayers.length})
              </h3>
              <button
                type="button"
                onClick={() => setStarredOnly((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  starredOnly
                    ? 'border-[#F5B301] bg-[#F5B301] text-[#0A0A0A]'
                    : 'border-[#2B2B2B] bg-[#0A0A0A] text-[#A8A8A8]'
                }`}
              >
                <Star className="h-3 w-3" />
                Shortlist ({shortlist.length})
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[#A8A8A8]">
              Star targets privately — you&apos;ll get an alert when they go on the block.
            </p>
            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
              {visibleUpcoming.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#A8A8A8]">
                  {starredOnly ? 'No starred players remaining.' : 'No upcoming players.'}
                </p>
              ) : (
                visibleUpcoming.slice(0, 40).map((p) => {
                  const starred = shortlist.includes(p._id);
                  return (
                    <div
                      key={p._id}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                        starred
                          ? 'border-[#F5B301]/50 bg-[#F5B301]/10'
                          : 'border-[#2B2B2B] bg-[#0A0A0A]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleStar(p._id)}
                          className={`shrink-0 ${
                            starred ? 'text-[#F5B301]' : 'text-[#A8A8A8]/50 hover:text-[#F5B301]'
                          }`}
                          title="Toggle private shortlist"
                        >
                          <Star className={`h-4 w-4 ${starred ? 'fill-current' : ''}`} />
                        </button>
                        <span className="truncate font-medium text-[#FFFFFF]">
                          {p.name} <span className="text-[#A8A8A8]">({p.role})</span>
                        </span>
                      </div>
                      <span className="shrink-0 font-semibold text-[#F5B301]">
                        {formatCurrency(p.basePrice)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
