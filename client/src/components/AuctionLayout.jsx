import { useEffect } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { ArrowLeft, Settings, Shield, Users, Radio, Copy, Play, Tv } from 'lucide-react';
import { useAuctionStore } from '../store/auctionStore';
import { useToastStore } from '../store/toastStore';
import { resolveMediaUrl } from '../api/client';
import { formatDate } from '../utils/format';
import StatusBadge from './StatusBadge';
import LoadingSpinner from './LoadingSpinner';

export default function AuctionLayout({ children }) {
  const { id } = useParams();
  const { currentAuction, loadingDetail, fetchAuctionById } = useAuctionStore();
  const toast = useToastStore();

  useEffect(() => {
    if (id && currentAuction?._id !== id) {
      fetchAuctionById(id).catch((err) => toast.error(err.message));
    }
  }, [id, currentAuction?._id, fetchAuctionById, toast]);

  const copyKey = () => {
    if (!currentAuction?.passKey) return;
    navigator.clipboard.writeText(currentAuction.passKey);
    toast.success(`Copied auction pass key ${currentAuction.passKey}`);
  };

  if (loadingDetail && currentAuction?._id !== id) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <LoadingSpinner label="Loading auction workspace..." />
      </div>
    );
  }

  if (!currentAuction) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-8 text-center">
          <p className="text-lg font-semibold text-[#FFFFFF]">Auction not found</p>
          <Link
            to="/dashboard"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#F5B301] px-4 py-2 text-sm font-semibold text-[#0A0A0A]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to My Auctions
          </Link>
        </div>
      </div>
    );
  }

  const tabClass = ({ isActive }) =>
    `inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition-colors ${isActive
      ? 'border-[#F5B301] text-[#F5B301]'
      : 'border-transparent text-[#A8A8A8] hover:text-[#FFFFFF]'
    }`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex items-center justify-between">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A8A8A8] hover:text-[#F5B301]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Auctions
        </Link>
      </div>

      <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            {currentAuction.logo ? (
              <img
                src={resolveMediaUrl(currentAuction.logo)}
                alt={currentAuction.name}
                className="h-14 w-14 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#F5B301]/30 bg-[#0A0A0A] font-display text-2xl text-[#F5B301]">
                {currentAuction.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-3xl tracking-wide text-[#FFFFFF]">
                  {currentAuction.name}
                </h1>
                <StatusBadge status={currentAuction.status} />
              </div>
              <p className="mt-1 text-xs text-[#A8A8A8]">
                Scheduled: {formatDate(currentAuction.date)} · Squad {currentAuction.minSquad}–
                {currentAuction.maxSquad} players
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={copyKey}
              className="inline-flex items-center gap-2 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2 text-xs font-medium text-[#FFFFFF] hover:border-[#F5B301]"
            >
              <span className="text-[#A8A8A8]">Auction Key:</span>
              <span className="font-mono font-semibold text-[#F5B301]">{currentAuction.passKey}</span>
              <Copy className="h-3.5 w-3.5 text-[#A8A8A8]" />
            </button>

            <a
              href={`/auction/${id}/live`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
            >
              <Tv className="h-3.5 w-3.5 text-[#F5B301]" />
              Spectator View
            </a>

            {['draft', 'ready'].includes(currentAuction.status) ? (
              <Link
                to={`/auctions/${id}/start`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B301] px-4 py-2 text-xs font-bold text-[#0A0A0A] hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5" />
                Start Auction
              </Link>
            ) : (
              <Link
                to={`/auctions/${id}/control`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#22C55E] px-4 py-2 text-xs font-bold text-[#0A0A0A] hover:opacity-90"
              >
                <Radio className="h-3.5 w-3.5" />
                Live Control
              </Link>
            )}
          </div>
        </div>

        <div className="mt-5 flex overflow-x-auto border-t border-[#2B2B2B] pt-1">
          <NavLink to={`/auctions/${id}`} end className={tabClass}>
            <Settings className="h-4 w-4" />
            Setup & Rules
          </NavLink>
          <NavLink to={`/auctions/${id}/teams`} className={tabClass}>
            <Shield className="h-4 w-4" />
            Teams & Pass Keys
          </NavLink>
          <NavLink to={`/auctions/${id}/players`} className={tabClass}>
            <Users className="h-4 w-4" />
            Players & Retentions
          </NavLink>
          {['draft', 'ready'].includes(currentAuction.status) && (
            <NavLink to={`/auctions/${id}/start`} className={tabClass}>
              <Play className="h-4 w-4" />
              Start Checklist
            </NavLink>
          )}
          <NavLink to={`/auctions/${id}/control`} className={tabClass}>
            <Radio className="h-4 w-4" />
            Live Control Panel
          </NavLink>
        </div>
      </div>

      <div className="mt-6">{children}</div>
    </div>
  );
}
