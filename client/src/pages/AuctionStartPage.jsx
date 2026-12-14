import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Play,
  Shield,
  Users,
  RefreshCw,
} from 'lucide-react';
import AuctionLayout from '../components/AuctionLayout';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { api } from '../api/client';
import { useLiveStore } from '../store/liveStore';
import { useAuctionStore } from '../store/auctionStore';
import { useToastStore } from '../store/toastStore';

export default function AuctionStartPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToastStore();
  const { startAuction } = useLiveStore();
  const { fetchAuctionById } = useAuctionStore();

  const [checklist, setChecklist] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  const loadChecklist = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/auctions/${id}/checklist`);
      setChecklist(res.data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) loadChecklist();
  }, [id]);

  const handleConfirmStart = async () => {
    setStarting(true);
    try {
      await startAuction(id);
      await fetchAuctionById(id).catch(() => {});
      toast.success('Auction is now LIVE! Setup rules are locked.');
      setConfirmOpen(false);
      navigate(`/auctions/${id}/control`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setStarting(false);
    }
  };

  const auction = checklist?.auction;
  const alreadyStarted = auction && ['live', 'paused', 'completed'].includes(auction.status);

  return (
    <AuctionLayout>
      {loading ? (
        <LoadingSpinner label="Running pre-start auction checks..." />
      ) : !checklist ? (
        <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-8 text-center text-sm text-[#A8A8A8]">
          Unable to load pre-start checklist.
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F5B301]">
                Pre-Start Verification
              </p>
              <h2 className="mt-1 font-display text-3xl tracking-wide text-[#FFFFFF]">
                AUCTION READINESS CHECKLIST
              </h2>
              <p className="mt-1 text-xs text-[#A8A8A8]">
                Verify teams, players, and rules before opening the live auction room.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={loadChecklist}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#F5B301]" />
                Re-check
              </button>

              {alreadyStarted ? (
                <Link
                  to={`/auctions/${id}/control`}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#22C55E] px-5 py-2.5 text-sm font-bold text-[#0A0A0A]"
                >
                  <Play className="h-4 w-4" />
                  Open Live Control Panel
                </Link>
              ) : (
                <button
                  disabled={!checklist.readyToStart}
                  onClick={() => setConfirmOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#F5B301] px-6 py-2.5 text-sm font-bold text-[#0A0A0A] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Play className="h-4 w-4" />
                  Start Auction
                </button>
              )}
            </div>
          </div>

          {/* Checklist Items */}
          <div className="space-y-3">
            {checklist.items.map((item) => {
              const isGreen = item.ok;
              const isOptionalWarn = !item.ok && !item.required;
              return (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-4 rounded-2xl border p-4 ${
                    isGreen
                      ? 'border-[#22C55E]/35 bg-[#161616]'
                      : isOptionalWarn
                      ? 'border-[#F5B301]/35 bg-[#161616]'
                      : 'border-[#EF4444]/45 bg-[#161616]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {isGreen ? (
                      <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#22C55E]" />
                    ) : isOptionalWarn ? (
                      <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-[#F5B301]" />
                    ) : (
                      <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-[#EF4444]" />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-[#FFFFFF]">{item.label}</p>
                      <p className="mt-0.5 text-xs text-[#A8A8A8]">{item.detail}</p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      isGreen
                        ? 'bg-[#22C55E]/15 text-[#22C55E]'
                        : isOptionalWarn
                        ? 'bg-[#F5B301]/15 text-[#F5B301]'
                        : 'bg-[#EF4444]/15 text-[#EF4444]'
                    }`}
                  >
                    {isGreen ? 'Passed' : isOptionalWarn ? 'Can Start Anyway' : 'Required'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Teams Joined Breakdown */}
          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-[#F5B301]" />
                <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                  TEAMS APPROVED ({checklist.summary.approvedCount ?? 0}/{checklist.summary.teamCount})
                </h3>
              </div>
              <Link
                to={`/auctions/${id}/teams`}
                className="text-xs font-semibold text-[#F5B301] hover:underline"
              >
                Manage Teams &amp; Keys
              </Link>
            </div>

            {checklist.teamsStatus.length === 0 ? (
              <p className="mt-4 text-sm text-[#A8A8A8]">No teams added yet.</p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {checklist.teamsStatus.map((team) => (
                  <div
                    key={team._id}
                    className="flex items-center justify-between rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: team.color || '#F5B301' }}
                      />
                      <div>
                        <span className="text-sm font-semibold text-[#FFFFFF]">{team.name}</span>
                        {(team.ownerName || team.captainName) && (
                          <p className="text-[11px] text-[#A8A8A8]">
                            {team.ownerName || '—'} / Cap: {team.captainName || '—'}
                          </p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold uppercase ${
                        team.joinStatus === 'approved'
                          ? 'text-[#22C55E]'
                          : team.joinStatus === 'pending'
                          ? 'text-[#F5B301]'
                          : team.joinStatus === 'rejected' || team.joinStatus === 'removed'
                          ? 'text-[#EF4444]'
                          : 'text-[#A8A8A8]'
                      }`}
                    >
                      {(team.joinStatus || (team.claimed ? 'approved' : 'not_joined')).replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {!checklist.readyToStart && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-4 text-sm text-[#EF4444]">
              <span>Fix all required red items above before starting the auction.</span>
              <div className="flex gap-2">
                <Link
                  to={`/auctions/${id}/teams`}
                  className="rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF]"
                >
                  Add Teams
                </Link>
                <Link
                  to={`/auctions/${id}/players`}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF]"
                >
                  <Users className="h-3.5 w-3.5" />
                  Manage Players
                </Link>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirm Start Dialog */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="CONFIRM AUCTION START"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[#FFFFFF]">
            Start auction? Setup rules will be locked.
          </p>
          <p className="rounded-xl border border-[#F5B301]/35 bg-[#0A0A0A] p-3.5 text-xs text-[#A8A8A8]">
            Once started, team purse, squad sizes, overseas limit, bid increment rules, and
            pre-auction retentions can no longer be edited. Connected owners and spectators will
            automatically transition to the live auction room.
          </p>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm font-medium text-[#A8A8A8]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={starting}
              onClick={handleConfirmStart}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A] disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {starting ? 'Starting...' : 'Yes, Start Auction'}
            </button>
          </div>
        </div>
      </Modal>
    </AuctionLayout>
  );
}
