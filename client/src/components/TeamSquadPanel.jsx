import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Search, Download, Shield, Users, Image as ImageIcon } from 'lucide-react';
import { resolveMediaUrl } from '../api/client';
import { formatCurrency, PLAYER_ROLES } from '../utils/format';
import { downloadTeamCardPng } from '../utils/teamCardPng';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function TeamSquadPanel({ team, auction, open, onClose }) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');

  const players = useMemo(() => {
    const list = Array.isArray(team?.players) ? [...team.players] : [];
    return list.sort((a, b) => (b?.soldPrice ?? b?.basePrice ?? 0) - (a?.soldPrice ?? a?.basePrice ?? 0));
  }, [team]);

  const filteredPlayers = useMemo(() => {
    return players.filter((p) => {
      if (roleFilter !== 'All' && p.role !== roleFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const nameMatch = p.name?.toLowerCase().includes(q);
        const catMatch = p.category?.toLowerCase().includes(q);
        if (!nameMatch && !catMatch) return false;
      }
      return true;
    });
  }, [players, roleFilter, search]);

  const purseTotal = Number(auction?.purse || 0);
  const purseRemaining = Number(team?.purseRemaining ?? 0);
  const purseSpent =
    team?.purseSpent !== null && team?.purseSpent !== undefined
      ? Number(team.purseSpent)
      : Math.max(0, purseTotal - purseRemaining);

  const isCompleted = auction?.status === 'completed';
  const pdfUrl =
    team && auction
      ? `${API_BASE_URL}/public/auctions/${auction._id}/export/pdf?team=${team._id}`
      : '#';

  return (
    <AnimatePresence>
      {open && team && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0A0A0A]/80 backdrop-blur-sm md:items-stretch md:justify-end"
        >
          <motion.aside
            initial={{ y: '100%', x: 0 }}
            animate={{ y: 0, x: 0 }}
            exit={{ y: '100%', x: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full flex-col rounded-t-3xl border border-[#2B2B2B] bg-[#161616] shadow-2xl md:h-full md:max-h-full md:max-w-lg md:rounded-none md:rounded-l-3xl"
          >
            {/* Header */}
            <div
              className="border-b border-[#2B2B2B] p-5"
              style={{ borderTop: `4px solid ${team.color || '#F5B301'}` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  {team.logo ? (
                    <img
                      src={resolveMediaUrl(team.logo)}
                      alt={team.name}
                      className="h-14 w-14 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] font-display text-2xl"
                      style={{ color: team.color || '#F5B301' }}
                    >
                      {team.shortName || team.name?.slice(0, 3).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h2 className="font-display text-3xl leading-none tracking-wide text-[#FFFFFF]">
                      {team.name}
                    </h2>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#A8A8A8]">
                      <Users className="h-3.5 w-3.5 text-[#F5B301]" />
                      {players.length} / {auction?.maxSquad || '—'} Players
                    </p>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  aria-label="Close squad panel"
                  className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-2 text-[#A8A8A8] hover:border-[#F5B301] hover:text-[#FFFFFF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {(team.ownerName || team.captainName) && (
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs text-[#A8A8A8]">
                  <div className="flex items-center gap-1.5">
                    {team.ownerPhoto && (
                      <img
                        src={resolveMediaUrl(team.ownerPhoto)}
                        alt={team.ownerName}
                        className="h-5 w-5 rounded-full object-cover"
                      />
                    )}
                    <span>
                      Owner: <strong className="text-[#FFFFFF]">{team.ownerName || '—'}</strong>
                    </span>
                  </div>
                  <span>|</span>
                  <div className="flex items-center gap-1.5">
                    {team.captainPhoto && (
                      <img
                        src={resolveMediaUrl(team.captainPhoto)}
                        alt={team.captainName}
                        className="h-5 w-5 rounded-full object-cover"
                      />
                    )}
                    <span>
                      Captain: <strong className="text-[#FFFFFF]">{team.captainName || '—'}</strong>
                    </span>
                  </div>
                </div>
              )}

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Purse Spent</p>
                  <p className="font-display text-2xl text-[#F5B301]">
                    {formatCurrency(purseSpent)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">
                    Purse Remaining
                  </p>
                  <p className="font-display text-2xl text-[#FFFFFF]">
                    {formatCurrency(purseRemaining)}
                  </p>
                </div>
              </div>

              {/* Search & Role Filters */}
              <div className="mt-4 space-y-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#A8A8A8]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search player or category..."
                    className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] py-2 pr-3 pl-9 text-xs text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {['All', ...PLAYER_ROLES].map((role) => {
                    const active = roleFilter === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setRoleFilter(role)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[#F5B301] bg-[#F5B301] text-[#0A0A0A]'
                            : 'border-[#2B2B2B] bg-[#0A0A0A] text-[#A8A8A8] hover:text-[#FFFFFF]'
                        }`}
                      >
                        {role}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Player List */}
            <div className="flex-1 overflow-y-auto p-5">
              {players.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#2B2B2B] bg-[#0A0A0A] py-12 text-center">
                  <Shield className="h-9 w-9 text-[#A8A8A8]/50" />
                  <p className="mt-3 font-display text-2xl text-[#FFFFFF]">NO PLAYERS BOUGHT YET</p>
                  <p className="mt-1 text-xs text-[#A8A8A8]">
                    Players bought or retained by {team.name} will appear here live.
                  </p>
                </div>
              ) : filteredPlayers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#2B2B2B] bg-[#0A0A0A] py-10 text-center text-xs text-[#A8A8A8]">
                  No players match your current filter.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredPlayers.map((player, idx) => (
                    <div
                      key={player._id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3 transition-colors hover:border-[#F5B301]/40"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-5 text-center font-mono text-xs text-[#A8A8A8]">
                          {idx + 1}
                        </span>
                        {player.photo ? (
                          <img
                            src={resolveMediaUrl(player.photo)}
                            alt={player.name}
                            className="h-11 w-11 shrink-0 rounded-xl border border-[#2B2B2B] object-cover"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#161616] font-display text-lg text-[#F5B301]">
                            {player.name?.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-[#FFFFFF]">
                              {player.name}
                            </p>
                            {player.status === 'retained' && (
                              <span className="rounded-full border border-[#F5B301]/40 bg-[#F5B301]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#F5B301]">
                                Retained
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#A8A8A8]">
                            {player.role} · {player.category || 'Standard'}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="font-display text-2xl leading-none text-[#F5B301]">
                          {formatCurrency(player.soldPrice ?? player.basePrice ?? 0)}
                        </p>
                        <p className="mt-0.5 text-[10px] uppercase tracking-wider text-[#A8A8A8]">
                          {player.status === 'retained' ? 'Retained' : 'Sold Price'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-[#2B2B2B] bg-[#0A0A0A] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">
                    Total Squad Spend ({players.length} players)
                  </p>
                  <p className="font-display text-2xl text-[#F5B301]">{formatCurrency(purseSpent)}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadTeamCardPng({ team, auction })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#161616] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-[#F5B301]" />
                    Team Card PNG
                  </button>
                  {isCompleted && (
                    <a
                      href={pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B301] px-4 py-2 text-xs font-bold text-[#0A0A0A] hover:opacity-90"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Team PDF
                    </a>
                  )}
                </div>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
