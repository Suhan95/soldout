import { motion } from 'framer-motion';
import { Clock, Gavel } from 'lucide-react';
import { formatDate } from '../utils/format';
import { resolveMediaUrl } from '../api/client';

export default function AuctionWaitingScreen({ auction, roleLabel = 'Live Broadcast', extraInfo = null }) {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-2xl items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full rounded-3xl border border-[#2B2B2B] bg-[#161616] p-8 text-center shadow-2xl"
      >
        <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-[#F5B301]/25" />
          {auction?.logo ? (
            <img
              src={resolveMediaUrl(auction.logo)}
              alt={auction.name}
              className="relative h-20 w-20 rounded-2xl border border-[#F5B301]/50 object-cover"
            />
          ) : (
            <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-[#F5B301]/50 bg-[#0A0A0A] text-[#F5B301]">
              <Gavel className="h-9 w-9" />
            </div>
          )}
        </div>

        <span className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#F5B301]/40 bg-[#0A0A0A] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#F5B301]">
          <Clock className="h-3.5 w-3.5 animate-pulse" />
          {roleLabel}
        </span>

        <h1 className="mt-4 font-display text-4xl tracking-wider text-[#FFFFFF] sm:text-5xl">
          {auction?.name || 'AUCTION ROOM'}
        </h1>
        <p className="mt-2 text-sm text-[#A8A8A8]">
          Scheduled: {formatDate(auction?.date)} · Status:{' '}
          <span className="font-semibold uppercase text-[#F5B301]">{auction?.status || 'draft'}</span>
        </p>

        <div className="mt-6 rounded-2xl border border-[#2B2B2B] bg-[#0A0A0A] p-5">
          <p className="font-display text-2xl tracking-wide text-[#FFFFFF]">
            WAITING FOR AUCTION TO START
          </p>
          <p className="mt-1.5 text-sm text-[#A8A8A8]">
            Stay on this screen — it will switch automatically to the live auction floor the moment
            the organizer starts the auction.
          </p>
        </div>

        {extraInfo}
      </motion.div>
    </div>
  );
}
