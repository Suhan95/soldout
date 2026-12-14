import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Tv,
  Search,
  Link2,
  ArrowRight,
  Calendar,
  Shield,
  Users,
  Radio,
  Clock,
  Trophy,
  KeyRound,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../api/client';
import { formatDate } from '../utils/format';

function PublicStatusPill({ status }) {
  const s = String(status || '').toLowerCase();
  if (s === 'live') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/40 bg-[#22C55E]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#22C55E]">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22C55E]" />
        LIVE
      </span>
    );
  }
  if (s === 'paused') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5B301]/40 bg-[#F5B301]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#F5B301]">
        PAUSED
      </span>
    );
  }
  if (s === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/25 bg-[#FFFFFF]/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#FFFFFF]">
        COMPLETED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5B301]/40 bg-[#F5B301]/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#F5B301]">
      UPCOMING
    </span>
  );
}

function AuctionCard({ auction, idx }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.04 }}
    >
      <Link
        to={`/auction/${auction._id}/live`}
        className="group flex h-full flex-col justify-between rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5 transition-all hover:border-[#F5B301]/65"
      >
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {auction.logo ? (
                <img
                  src={resolveMediaUrl(auction.logo)}
                  alt={auction.name}
                  className="h-12 w-12 rounded-xl border border-[#2B2B2B] object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F5B301]/30 bg-[#0A0A0A] font-display text-xl text-[#F5B301]">
                  {auction.name?.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h3 className="truncate font-display text-2xl leading-tight tracking-wide text-[#FFFFFF] group-hover:text-[#F5B301]">
                  {auction.name}
                </h3>
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#A8A8A8]">
                  <Calendar className="h-3.5 w-3.5" />
                  {formatDate(auction.date)}
                </p>
              </div>
            </div>
            <PublicStatusPill status={auction.status} />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#F5B301]" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Teams</p>
                <p className="font-display text-xl leading-none text-[#FFFFFF]">
                  {auction.teamCount ?? 0}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 border-l border-[#2B2B2B] pl-3">
              <Users className="h-4 w-4 text-[#F5B301]" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Players</p>
                <p className="font-display text-xl leading-none text-[#FFFFFF]">
                  {auction.playerCount ?? 0}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#2B2B2B] pt-3 text-xs font-semibold text-[#F5B301]">
          <span>
            {auction.status === 'completed'
              ? 'View Results & Squads'
              : auction.status === 'live'
              ? 'Watch Live Broadcast'
              : 'Open Auction Room'}
          </span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </div>
      </Link>
    </motion.div>
  );
}

export default function PublicLivePage() {
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState('');
  const [resolvingLink, setResolvingLink] = useState(false);

  const [data, setData] = useState({ live: [], upcoming: [], completed: [], auctions: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/public/auctions', {
          params: query.trim() ? { q: query.trim() } : {},
        });
        if (active) {
          setData(res.data.data);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const handleOpenLink = async (e) => {
    e.preventDefault();
    const raw = linkInput.trim();
    if (!raw) return;

    setLinkError('');
    setResolvingLink(true);
    try {
      const res = await api.get('/public/auctions/resolve', { params: { q: raw } });
      const auction = res.data.data.auction;
      navigate(`/auction/${auction._id}/live`);
    } catch (err) {
      setLinkError(err.message);
    } finally {
      setResolvingLink(false);
    }
  };

  const sections = [
    {
      id: 'live',
      title: 'LIVE NOW',
      icon: Radio,
      iconColor: 'text-[#22C55E]',
      items: data.live || [],
    },
    {
      id: 'upcoming',
      title: 'UPCOMING AUCTIONS',
      icon: Clock,
      iconColor: 'text-[#F5B301]',
      items: data.upcoming || [],
    },
    {
      id: 'completed',
      title: 'COMPLETED RESULTS',
      icon: Trophy,
      iconColor: 'text-[#FFFFFF]',
      items: data.completed || [],
    },
  ];

  const totalCount = (data.auctions || []).length;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="rounded-3xl border border-[#2B2B2B] bg-[#161616] p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#F5B301]/40 bg-[#0A0A0A] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#F5B301]">
              <Tv className="h-3.5 w-3.5" />
              Spectator Arena
            </span>
            <h1 className="mt-3 font-display text-4xl tracking-wider text-[#FFFFFF] sm:text-5xl">
              PUBLIC LIVE AUCTIONS
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-[#A8A8A8]">
              Follow live bidding, explore team squads and remaining purses in real time, or paste
              a direct auction link below.{' '}
              <Link to="/join" className="font-semibold text-[#F5B301] hover:underline">
                Team owner? Join here →
              </Link>
            </p>
          </div>

          {/* Search & Direct Link Opener */}
          <div className="grid w-full gap-3 sm:grid-cols-2 lg:w-auto lg:min-w-[540px]">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A8A8A8]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search public auction name or ID..."
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] py-2.5 pr-4 pl-10 text-sm text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <form onSubmit={handleOpenLink} className="flex gap-2">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#A8A8A8]" />
                <input
                  type="text"
                  value={linkInput}
                  onChange={(e) => {
                    setLinkInput(e.target.value);
                    setLinkError('');
                  }}
                  placeholder="Paste auction link or ID..."
                  className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] py-2.5 pr-3 pl-9 text-sm text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={resolvingLink || !linkInput.trim()}
                className="rounded-xl bg-[#F5B301] px-4 py-2.5 text-sm font-bold text-[#0A0A0A] transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {resolvingLink ? '...' : 'Open'}
              </button>
            </form>
          </div>
        </div>

        {linkError && (
          <div className="mt-4 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-xs text-[#EF4444]">
            {linkError}
          </div>
        )}
      </div>

      {/* Directory Content */}
      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-52 animate-pulse rounded-2xl border border-[#2B2B2B] bg-[#161616]"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-[#EF4444]/40 bg-[#161616] p-8 text-center text-sm text-[#EF4444]">
          {error}
        </div>
      ) : totalCount === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#2B2B2B] bg-[#161616] p-12 text-center">
          <Tv className="mx-auto h-12 w-12 text-[#F5B301]" />
          <h2 className="mt-4 font-display text-3xl text-[#FFFFFF]">
            {query.trim() ? 'NO MATCHING PUBLIC AUCTIONS' : 'NO PUBLIC AUCTIONS LISTED YET'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#A8A8A8]">
            {query.trim()
              ? 'Try another search term or paste a direct auction link above.'
              : 'Organizers can list their tournament publicly in Auction Settings, or share a direct spectator link with you.'}
          </p>
        </div>
      ) : (
        <div className="space-y-10">
          {sections.map((section) => {
            if (!section.items.length) return null;
            const Icon = section.icon;
            return (
              <section key={section.id} className="space-y-4">
                <div className="flex items-center gap-2.5 border-b border-[#2B2B2B] pb-3">
                  <Icon className={`h-5 w-5 ${section.iconColor}`} />
                  <h2 className="font-display text-3xl tracking-wide text-[#FFFFFF]">
                    {section.title}
                  </h2>
                  <span className="rounded-full bg-[#161616] px-2.5 py-0.5 text-xs font-semibold text-[#A8A8A8]">
                    {section.items.length}
                  </span>
                </div>
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {section.items.map((auction, idx) => (
                    <AuctionCard key={auction._id} auction={auction} idx={idx} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
