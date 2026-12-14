import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  PlusCircle,
  Calendar,
  Shield,
  Users,
  Trash2,
  ArrowRight,
  Copy,
  Gavel,
} from 'lucide-react';
import { useAuctionStore } from '../store/auctionStore';
import { useToastStore } from '../store/toastStore';
import { resolveMediaUrl } from '../api/client';
import { formatCurrency, formatDate } from '../utils/format';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';

export default function DashboardPage() {
  const { auctions, loadingAuctions, fetchAuctions, deleteAuction } = useAuctionStore();
  const toast = useToastStore();
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    fetchAuctions().catch((err) => toast.error(err.message));
  }, [fetchAuctions, toast]);

  const handleDelete = async (auction) => {
    if (!window.confirm(`Delete "${auction.name}" and all its teams and players?`)) return;
    setDeletingId(auction._id);
    try {
      await deleteAuction(auction._id);
      toast.success('Auction deleted.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const copyPassKey = (key) => {
    navigator.clipboard.writeText(key);
    toast.success(`Copied auction pass key ${key}`);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#2B2B2B] pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F5B301]">
            Organizer Dashboard
          </p>
          <h1 className="mt-1 font-display text-4xl tracking-wide text-[#FFFFFF]">MY AUCTIONS</h1>
        </div>
        <Link
          to="/auctions/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5B301] px-5 py-3 text-sm font-bold text-[#0A0A0A] transition-opacity hover:opacity-90"
        >
          <PlusCircle className="h-4 w-4" />
          Create New Auction
        </Link>
      </div>

      {loadingAuctions ? (
        <LoadingSpinner label="Loading your auctions..." />
      ) : auctions.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-[#2B2B2B] bg-[#161616] p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0A0A0A] text-[#F5B301]">
            <Gavel className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-display text-3xl tracking-wide text-[#FFFFFF]">
            NO AUCTIONS CREATED YET
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#A8A8A8]">
            Set up your first tournament auction with team purses, squad limits, bid increment tiers,
            and player pools.
          </p>
          <Link
            to="/auctions/new"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#F5B301] px-5 py-3 text-sm font-bold text-[#0A0A0A]"
          >
            <PlusCircle className="h-4 w-4" />
            Launch Auction Wizard
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {auctions.map((auction, idx) => {
            const stats = auction.playerStats || {};
            return (
              <motion.div
                key={auction._id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                className="flex flex-col justify-between rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5 transition-colors hover:border-[#F5B301]/50"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {auction.logo ? (
                        <img
                          src={resolveMediaUrl(auction.logo)}
                          alt={auction.name}
                          className="h-12 w-12 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F5B301]/30 bg-[#0A0A0A] font-display text-xl text-[#F5B301]">
                          {auction.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <h2 className="font-display text-2xl leading-tight tracking-wide text-[#FFFFFF]">
                          {auction.name}
                        </h2>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#A8A8A8]">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDate(auction.date)}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={auction.status} />
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3 text-center">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Purse</p>
                      <p className="mt-0.5 font-display text-xl text-[#F5B301]">
                        {formatCurrency(auction.purse)}
                      </p>
                    </div>
                    <div className="border-x border-[#2B2B2B]">
                      <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Teams</p>
                      <p className="mt-0.5 inline-flex items-center gap-1 font-display text-xl text-[#FFFFFF]">
                        <Shield className="h-3.5 w-3.5 text-[#F5B301]" />
                        {auction.teamCount ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Players</p>
                      <p className="mt-0.5 inline-flex items-center gap-1 font-display text-xl text-[#FFFFFF]">
                        <Users className="h-3.5 w-3.5 text-[#F5B301]" />
                        {stats.total ?? 0}
                      </p>
                    </div>
                  </div>

                  {stats.pending > 0 && (
                    <div className="mt-3 rounded-lg border border-[#F5B301]/35 bg-[#F5B301]/10 px-3 py-1.5 text-xs font-medium text-[#F5B301]">
                      {stats.pending} self-registered player{stats.pending > 1 ? 's' : ''} awaiting
                      approval
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs">
                    <span className="text-[#A8A8A8]">Auction Pass Key</span>
                    <button
                      onClick={() => copyPassKey(auction.passKey)}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#F5B301] hover:underline"
                    >
                      {auction.passKey}
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-2 border-t border-[#2B2B2B] pt-4">
                  <Link
                    to={`/auctions/${auction._id}`}
                    className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-center text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
                  >
                    Setup
                  </Link>
                  <Link
                    to={`/auctions/${auction._id}/teams`}
                    className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-center text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
                  >
                    Teams
                  </Link>
                  <Link
                    to={`/auctions/${auction._id}/players`}
                    className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-center text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
                  >
                    Players
                  </Link>
                  <Link
                    to={
                      ['draft', 'ready'].includes(auction.status)
                        ? `/auctions/${auction._id}/start`
                        : `/auctions/${auction._id}/control`
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#F5B301] px-3 py-2 text-xs font-bold text-[#0A0A0A] hover:opacity-90"
                  >
                    {['draft', 'ready'].includes(auction.status) ? 'Start' : 'Live Panel'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    onClick={() => handleDelete(auction)}
                    disabled={deletingId === auction._id}
                    title="Delete auction"
                    className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-2 text-[#A8A8A8] transition-colors hover:border-[#EF4444] hover:text-[#EF4444] disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
