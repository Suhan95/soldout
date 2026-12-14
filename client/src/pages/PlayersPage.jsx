import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Copy,
  Check,
  X,
  Lock,
  Unlock,
  Edit3,
  Trash2,
  Upload,
  UserCheck,
  ExternalLink,
} from 'lucide-react';
import AuctionLayout from '../components/AuctionLayout';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import { useAuctionStore } from '../store/auctionStore';
import { useToastStore } from '../store/toastStore';
import { resolveMediaUrl } from '../api/client';
import {
  formatCurrency,
  PLAYER_ROLES,
  CATEGORY_PRESETS,
  BATTING_STYLES,
  BOWLING_STYLES,
} from '../utils/format';

const EMPTY_FORM = {
  name: '',
  role: 'Batsman',
  battingStyle: 'Right-hand bat',
  bowlingStyle: 'None',
  age: 24,
  category: 'Set A',
  tags: '',
  isOverseas: false,
  basePrice: 2000,
  statsNote: '',
};

export default function PlayersPage() {
  const { id: auctionId } = useParams();
  const {
    currentAuction,
    teams,
    players,
    loadingPlayers,
    fetchTeams,
    fetchPlayers,
    createPlayer,
    updatePlayer,
    retainPlayer,
    unretainPlayer,
    approvePlayer,
    rejectPlayer,
    deletePlayer,
  } = useAuctionStore();
  const toast = useToastStore();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [playerModalOpen, setPlayerModalOpen] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [savingPlayer, setSavingPlayer] = useState(false);

  const [retainModalPlayer, setRetainModalPlayer] = useState(null);
  const [retainTeamId, setRetainTeamId] = useState('');
  const [retainPrice, setRetainPrice] = useState('');
  const [retaining, setRetaining] = useState(false);

  useEffect(() => {
    if (!auctionId) return;
    fetchPlayers(auctionId).catch((err) => toast.error(err.message));
    fetchTeams(auctionId).catch(() => {});
  }, [auctionId, fetchPlayers, fetchTeams, toast]);

  const categories = useMemo(() => {
    const set = new Set(CATEGORY_PRESETS);
    players.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [players]);

  const pendingPlayers = useMemo(
    () => players.filter((p) => p.status === 'pending'),
    [players]
  );

  const filteredPlayers = useMemo(() => {
    return players.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchTag = (p.tags || []).some((t) => t.toLowerCase().includes(q));
        if (!matchName && !matchTag) return false;
      }
      return true;
    });
  }, [players, roleFilter, categoryFilter, statusFilter, search]);

  const counts = useMemo(() => {
    return players.reduce(
      (acc, p) => {
        if (p.status !== 'pending') acc.total += 1;
        acc[p.status] = (acc[p.status] || 0) + 1;
        return acc;
      },
      { total: 0, available: 0, retained: 0, sold: 0, unsold: 0, pending: 0 }
    );
  }, [players]);

  const selfRegisterUrl = `${window.location.origin}/register-player/${auctionId}`;

  const copySelfRegLink = () => {
    navigator.clipboard.writeText(selfRegisterUrl);
    toast.success('Copied player self-registration link!');
  };

  const openAddModal = () => {
    setEditingPlayer(null);
    setForm({
      ...EMPTY_FORM,
      basePrice: currentAuction?.settings?.minBasePrice || 2000,
    });
    setPhotoFile(null);
    setPhotoPreview('');
    setPlayerModalOpen(true);
  };

  const openEditModal = (player) => {
    setEditingPlayer(player);
    setForm({
      name: player.name,
      role: player.role,
      battingStyle: player.battingStyle || 'Right-hand bat',
      bowlingStyle: player.bowlingStyle || 'None',
      age: player.age ?? 24,
      category: player.category || 'Set A',
      tags: (player.tags || []).join(', '),
      isOverseas: Boolean(player.isOverseas),
      basePrice: player.basePrice ?? 1000,
      statsNote: player.statsNote || '',
    });
    setPhotoFile(null);
    setPhotoPreview(player.photo ? resolveMediaUrl(player.photo) : '');
    setPlayerModalOpen(true);
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSavePlayer = async (e) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append('name', form.name.trim());
    formData.append('role', form.role);
    formData.append('battingStyle', form.battingStyle);
    formData.append('bowlingStyle', form.bowlingStyle);
    formData.append('age', String(Number(form.age) || 24));
    formData.append('category', form.category.trim() || 'Set A');
    formData.append(
      'tags',
      JSON.stringify(
        form.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      )
    );
    formData.append('isOverseas', String(Boolean(form.isOverseas)));
    formData.append('basePrice', String(Number(form.basePrice) || 0));
    formData.append('statsNote', form.statsNote.trim());
    if (photoFile) formData.append('photo', photoFile);

    setSavingPlayer(true);
    try {
      if (editingPlayer) {
        await updatePlayer(editingPlayer._id, formData);
        toast.success(`Updated ${form.name.trim()}.`);
      } else {
        await createPlayer(auctionId, formData);
        toast.success(`Added ${form.name.trim()} to player pool.`);
      }
      setPlayerModalOpen(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPlayer(false);
    }
  };

  const openRetainModal = (player) => {
    setRetainModalPlayer(player);
    setRetainTeamId(teams[0]?._id || '');
    setRetainPrice(String(player.basePrice || 5000));
  };

  const handleRetainSubmit = async (e) => {
    e.preventDefault();
    if (!retainModalPlayer || !retainTeamId) return;
    setRetaining(true);
    try {
      await retainPlayer(retainModalPlayer._id, {
        teamId: retainTeamId,
        price: Number(retainPrice),
      });
      toast.success(`${retainModalPlayer.name} retained successfully!`);
      setRetainModalPlayer(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRetaining(false);
    }
  };

  const handleUnretain = async (player) => {
    if (!window.confirm(`Release ${player.name} from retention and refund purse?`)) return;
    try {
      await unretainPlayer(player._id);
      toast.success(`${player.name} released back to available pool.`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleApprove = async (player) => {
    try {
      await approvePlayer(player._id);
      toast.success(`Approved ${player.name}.`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleReject = async (player) => {
    if (!window.confirm(`Reject and remove ${player.name}'s registration?`)) return;
    try {
      await rejectPlayer(player._id);
      toast.success(`Rejected ${player.name}.`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async (player) => {
    if (!window.confirm(`Delete ${player.name}?`)) return;
    try {
      await deletePlayer(player._id);
      toast.success(`Deleted ${player.name}.`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <AuctionLayout>
      <div className="space-y-6">
        {/* Top Metrics + Self Registration Bar */}
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4 sm:grid-cols-5">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Total Pool</p>
              <p className="mt-0.5 font-display text-3xl text-[#FFFFFF]">{counts.total}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Available</p>
              <p className="mt-0.5 font-display text-3xl text-[#F5B301]">{counts.available}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Retained</p>
              <p className="mt-0.5 font-display text-3xl text-[#FFFFFF]">{counts.retained}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Sold</p>
              <p className="mt-0.5 font-display text-3xl text-[#22C55E]">{counts.sold}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Pending</p>
              <p className="mt-0.5 font-display text-3xl text-[#F5B301]">{counts.pending}</p>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#F5B301]">
                Public Player Self-Registration
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-[#A8A8A8]">
                {selfRegisterUrl}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={copySelfRegLink}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
              >
                <Copy className="h-3.5 w-3.5 text-[#F5B301]" />
                Copy Signup Link
              </button>
              <a
                href={selfRegisterUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-[#A8A8A8] hover:border-[#F5B301] hover:text-[#FFFFFF]"
              >
                Open
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>

        {/* Pending Self-Registrations Queue */}
        {pendingPlayers.length > 0 && (
          <div className="rounded-2xl border border-[#F5B301]/45 bg-[#161616] p-5">
            <div className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-[#F5B301]" />
              <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                PENDING SELF-REGISTRATIONS ({pendingPlayers.length})
              </h3>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {pendingPlayers.map((p) => (
                <div
                  key={p._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {p.photo ? (
                      <img
                        src={resolveMediaUrl(p.photo)}
                        alt={p.name}
                        className="h-11 w-11 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#161616] font-display text-lg text-[#F5B301]">
                        {p.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#FFFFFF]">{p.name}</p>
                      <p className="text-xs text-[#A8A8A8]">
                        {p.role} · Age {p.age} · Base {formatCurrency(p.basePrice)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      onClick={() => handleApprove(p)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#22C55E] px-3 py-1.5 text-xs font-bold text-[#0A0A0A] hover:opacity-90"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      onClick={() => handleReject(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#EF4444]/50 bg-[#EF4444]/10 px-2.5 py-1.5 text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444]/20"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filter Bar + Add Player */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#A8A8A8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player or tag..."
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] py-2 pr-3 pl-9 text-sm text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
            >
              <option value="all">All Roles</option>
              {PLAYER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
            >
              <option value="all">All Categories / Sets</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="available">Available</option>
              <option value="retained">Retained</option>
              <option value="sold">Sold</option>
              <option value="unsold">Unsold</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          <button
            onClick={openAddModal}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A] hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            Add Player
          </button>
        </div>

        {/* Players Table */}
        {loadingPlayers ? (
          <LoadingSpinner label="Loading players..." />
        ) : filteredPlayers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#2B2B2B] bg-[#161616] p-10 text-center">
            <p className="font-display text-2xl text-[#FFFFFF]">NO MATCHING PLAYERS</p>
            <p className="mt-1 text-sm text-[#A8A8A8]">
              Add players manually or share the self-registration link above.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[#2B2B2B] bg-[#161616]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#2B2B2B] bg-[#0A0A0A] text-[11px] uppercase tracking-wider text-[#A8A8A8]">
                  <tr>
                    <th className="px-4 py-3.5">Player</th>
                    <th className="px-4 py-3.5">Role &amp; Style</th>
                    <th className="px-4 py-3.5">Set / Tags</th>
                    <th className="px-4 py-3.5">Base Price</th>
                    <th className="px-4 py-3.5">Status / Team</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2B2B2B]">
                  {filteredPlayers.map((player) => (
                    <tr key={player._id} className="hover:bg-[#0A0A0A]/50">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          {player.photo ? (
                            <img
                              src={resolveMediaUrl(player.photo)}
                              alt={player.name}
                              className="h-10 w-10 rounded-xl border border-[#2B2B2B] object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] font-display text-base text-[#F5B301]">
                              {player.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#FFFFFF]">{player.name}</span>
                              {player.isOverseas && (
                                <span className="rounded bg-[#F5B301]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#F5B301]">
                                  Guest
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#A8A8A8]">Age {player.age}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#FFFFFF]">{player.role}</p>
                        <p className="text-xs text-[#A8A8A8]">
                          {player.battingStyle}
                          {player.bowlingStyle && player.bowlingStyle !== 'None'
                            ? ` · ${player.bowlingStyle}`
                            : ''}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="inline-block rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] px-2.5 py-0.5 text-xs font-semibold text-[#F5B301]">
                          {player.category}
                        </span>
                        {player.tags?.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {player.tags.map((t) => (
                              <span
                                key={t}
                                className="rounded bg-[#2B2B2B] px-1.5 py-0.5 text-[10px] text-[#A8A8A8]"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 font-display text-xl text-[#F5B301]">
                        {formatCurrency(player.basePrice)}
                      </td>

                      <td className="px-4 py-3.5">
                        <StatusBadge status={player.status} />
                        {player.soldTo && (
                          <p className="mt-1 text-xs font-medium text-[#FFFFFF]">
                            {player.soldTo.name} ·{' '}
                            <span className="text-[#F5B301]">
                              {formatCurrency(player.soldPrice)}
                            </span>
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {player.status === 'available' &&
                            currentAuction?.status === 'draft' &&
                            teams.length > 0 && (
                              <button
                                onClick={() => openRetainModal(player)}
                                title="Retain player to a team"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] px-2.5 py-1.5 text-xs font-semibold text-[#F5B301] hover:border-[#F5B301]"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                Retain
                              </button>
                            )}

                          {player.status === 'retained' && currentAuction?.status === 'draft' && (
                            <button
                              onClick={() => handleUnretain(player)}
                              title="Release retention"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] px-2.5 py-1.5 text-xs font-semibold text-[#A8A8A8] hover:border-[#EF4444] hover:text-[#EF4444]"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              Release
                            </button>
                          )}

                          {player.status === 'pending' && (
                            <button
                              onClick={() => handleApprove(player)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#22C55E] px-2.5 py-1.5 text-xs font-bold text-[#0A0A0A]"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                          )}

                          <button
                            onClick={() => openEditModal(player)}
                            title="Edit player"
                            className="rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] p-1.5 text-[#A8A8A8] hover:border-[#F5B301] hover:text-[#FFFFFF]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>

                          <button
                            onClick={() => handleDelete(player)}
                            title="Delete player"
                            className="rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] p-1.5 text-[#A8A8A8] hover:border-[#EF4444] hover:text-[#EF4444]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Player Modal */}
      <Modal
        open={playerModalOpen}
        onClose={() => setPlayerModalOpen(false)}
        title={editingPlayer ? 'EDIT PLAYER' : 'ADD PLAYER TO POOL'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSavePlayer} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Player Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Aarav Sharma"
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Playing Role *
              </label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              >
                {PLAYER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Batting Style
              </label>
              <select
                value={form.battingStyle}
                onChange={(e) => setForm({ ...form, battingStyle: e.target.value })}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              >
                {BATTING_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Bowling Style
              </label>
              <select
                value={form.bowlingStyle}
                onChange={(e) => setForm({ ...form, bowlingStyle: e.target.value })}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              >
                {BOWLING_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Category / Set
              </label>
              <input
                list="category-presets"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              />
              <datalist id="category-presets">
                {CATEGORY_PRESETS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                  Age
                </label>
                <input
                  type="number"
                  min={10}
                  max={70}
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                  className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                  Base Price *
                </label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  required
                  value={form.basePrice}
                  onChange={(e) => setForm({ ...form, basePrice: e.target.value })}
                  className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm font-semibold text-[#F5B301] focus:border-[#F5B301] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Custom Tags (comma-separated)
              </label>
              <input
                type="text"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                placeholder="e.g. Captain, Opener, Powerhitter"
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Stats / Bio Note
              </label>
              <input
                type="text"
                maxLength={200}
                value={form.statsNote}
                onChange={(e) => setForm({ ...form, statsNote: e.target.value })}
                placeholder="e.g. 420 runs @ SR 148 last season"
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3.5">
            <div className="flex items-center gap-3">
              {photoPreview ? (
                <img
                  src={photoPreview}
                  alt="Player preview"
                  className="h-12 w-12 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-[#2B2B2B] text-[10px] text-[#A8A8A8]">
                  PHOTO
                </div>
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#2B2B2B] bg-[#161616] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]">
                <Upload className="h-3.5 w-3.5 text-[#F5B301]" />
                {photoFile ? photoFile.name : 'Upload Player Photo'}
                <input type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
              </label>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-[#FFFFFF] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isOverseas}
                onChange={(e) => setForm({ ...form, isOverseas: e.target.checked })}
                className="h-4 w-4 accent-[#F5B301]"
              />
              Overseas / Guest Player
            </label>
          </div>

          <div className="flex justify-end gap-3 border-t border-[#2B2B2B] pt-4">
            <button
              type="button"
              onClick={() => setPlayerModalOpen(false)}
              className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm font-medium text-[#A8A8A8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPlayer}
              className="rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A] disabled:opacity-50"
            >
              {savingPlayer ? 'Saving...' : editingPlayer ? 'Update Player' : 'Add Player'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Retain Player Modal */}
      <Modal
        open={Boolean(retainModalPlayer)}
        onClose={() => setRetainModalPlayer(null)}
        title="RETAIN PLAYER"
        subtitle={
          retainModalPlayer
            ? `Lock ${retainModalPlayer.name} to a franchise before the auction starts.`
            : ''
        }
      >
        {retainModalPlayer && (
          <form onSubmit={handleRetainSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Select Franchise *
              </label>
              <select
                required
                value={retainTeamId}
                onChange={(e) => setRetainTeamId(e.target.value)}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              >
                {teams.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name} (Purse: {formatCurrency(t.purseRemaining)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Retention Price (deducted from team purse) *
              </label>
              <input
                type="number"
                min={0}
                step={500}
                required
                value={retainPrice}
                onChange={(e) => setRetainPrice(e.target.value)}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm font-semibold text-[#F5B301] focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-3 border-t border-[#2B2B2B] pt-4">
              <button
                type="button"
                onClick={() => setRetainModalPlayer(null)}
                className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm font-medium text-[#A8A8A8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={retaining}
                className="rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A] disabled:opacity-50"
              >
                {retaining ? 'Retaining...' : 'Confirm Retention'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </AuctionLayout>
  );
}
