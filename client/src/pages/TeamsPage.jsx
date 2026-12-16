import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Plus,
  Copy,
  RefreshCw,
  Ban,
  Edit3,
  Trash2,
  Upload,
  KeyRound,
  Shield,
  Users,
  UserCheck,
  Image as ImageIcon,
  Link2,
  MessageCircle,
  QrCode,
  Download,
} from 'lucide-react';
import AuctionLayout from '../components/AuctionLayout';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import JoinRequestsPanel from '../components/JoinRequestsPanel';
import { api, resolveMediaUrl } from '../api/client';
import { useAuctionStore } from '../store/auctionStore';
import { useToastStore } from '../store/toastStore';
import { formatCurrency, TEAM_COLOR_PRESETS } from '../utils/format';
import { downloadTeamCardPng } from '../utils/teamCardPng';
import { playJoinRequestSound } from '../utils/sound';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;
const HAS_SOCKET_SERVER =
  Boolean(import.meta.env.VITE_SOCKET_URL) ||
  (typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname));

function formatJoinStatusLabel(team) {
  const s = team.joinStatus || (team.claimed ? 'approved' : 'not_joined');
  if (s === 'pending') return 'Pending approval';
  if (s === 'approved') return 'Approved';
  if (s === 'rejected') return 'Rejected';
  if (s === 'removed') return 'Removed';
  return 'Not joined';
}

export default function TeamsPage() {
  const { id: auctionId } = useParams();
  const {
    currentAuction,
    teams,
    loadingTeams,
    fetchTeams,
    createTeam,
    updateTeam,
    regenerateTeamKey,
    revokeTeamKey,
    deleteTeam,
    regenerateAuctionKey,
  } = useAuctionStore();
  const toast = useToastStore();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [color, setColor] = useState('#F5B301');
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [saving, setSaving] = useState(false);

  const [requestsOpen, setRequestsOpen] = useState(false);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [requestsRefreshSignal, setRequestsRefreshSignal] = useState(0);
  const [qrTeam, setQrTeam] = useState(null);
  const qrCanvasWrapRef = useRef(null);

  useEffect(() => {
    if (!auctionId) return;
    fetchTeams(auctionId).catch((err) => toast.error(err.message));
    const refreshRequestsCount = () => {
      api
        .get(`/auctions/${auctionId}/join-requests`)
        .then((res) => setPendingRequestsCount(res.data.data.pendingCount || 0))
        .catch(() => {});
    };

    refreshRequestsCount();

    if (!HAS_SOCKET_SERVER) {
      const pollId = setInterval(refreshRequestsCount, 8000);
      return () => clearInterval(pollId);
    }

    const token = localStorage.getItem('soldout_token');
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });
    socket.on('connect', () => {
      socket.emit('organizer:joinRoom', { auctionId, token });
    });
    socket.on('owner:join_request', ({ request }) => {
      playJoinRequestSound();
      toast.info(
        `New join request: ${request?.ownerName || 'Owner'} for ${request?.team?.name || 'Team'}`
      );
      setPendingRequestsCount((c) => c + 1);
      setRequestsRefreshSignal((n) => n + 1);
      fetchTeams(auctionId).catch(() => {});
    });
    socket.on('owner:approved', () => {
      fetchTeams(auctionId).catch(() => {});
      setRequestsRefreshSignal((n) => n + 1);
    });
    socket.on('owner:rejected', () => {
      fetchTeams(auctionId).catch(() => {});
      setRequestsRefreshSignal((n) => n + 1);
    });
    socket.on('owner:removed', () => {
      fetchTeams(auctionId).catch(() => {});
      setRequestsRefreshSignal((n) => n + 1);
    });

    return () => {
      socket.disconnect();
    };
  }, [auctionId, fetchTeams, toast]);

  const openAddModal = () => {
    setEditingTeam(null);
    setName('');
    setShortName('');
    setColor('#F5B301');
    setLogoFile(null);
    setLogoPreview('');
    setModalOpen(true);
  };

  const openEditModal = (team) => {
    setEditingTeam(team);
    setName(team.name);
    setShortName(team.shortName || '');
    setColor(team.color || '#F5B301');
    setLogoFile(null);
    setLogoPreview(team.logo ? resolveMediaUrl(team.logo) : '');
    setModalOpen(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append('name', name.trim());
    if (shortName.trim()) formData.append('shortName', shortName.trim().toUpperCase());
    formData.append('color', color || '#F5B301');
    if (logoFile) formData.append('logo', logoFile);

    setSaving(true);
    try {
      if (editingTeam) {
        await updateTeam(editingTeam._id, formData);
        toast.success(`Updated ${name.trim()}.`);
      } else {
        await createTeam(auctionId, formData);
        toast.success(`Added team ${name.trim()} with unique pass key.`);
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const copyKey = (label, key) => {
    if (!key) return;
    navigator.clipboard.writeText(key);
    toast.success(`Copied ${label} key: ${key}`);
  };

  const buildInviteLink = (key) => `${window.location.origin}/join?key=${encodeURIComponent(key)}`;

  const buildInviteMessage = (team) => {
    const inviteLink = buildInviteLink(team.passKey);
    return `You are invited to join ${currentAuction?.name || 'our cricket auction'} as owner of ${team.name}.\nOpen: ${inviteLink}   Pass key: ${team.passKey}`;
  };

  const copyInviteLink = (team) => {
    if (!team.passKey) return;
    navigator.clipboard.writeText(buildInviteLink(team.passKey));
    toast.success(`Copied invite link for ${team.name}!`);
  };

  const openWhatsAppInvite = (team) => {
    if (!team.passKey) return;
    const text = buildInviteMessage(team);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const copyAllInvites = () => {
    const activeTeams = teams.filter((t) => !t.keyRevoked && t.passKey);
    if (activeTeams.length === 0) {
      toast.error('No teams with active pass keys to copy.');
      return;
    }
    const allText = activeTeams.map((t) => buildInviteMessage(t)).join('\n\n');
    navigator.clipboard.writeText(allText);
    toast.success(`Copied invite messages for ${activeTeams.length} teams!`);
  };

  const downloadQrPng = () => {
    const canvas = qrCanvasWrapRef.current?.querySelector('canvas');
    if (!canvas || !qrTeam) return;
    const link = document.createElement('a');
    const slug = qrTeam.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    link.download = `${slug || 'team'}-invite-qr.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleRegenerateTeamKey = async (team) => {
    if (
      !team.keyRevoked &&
      team.passKey &&
      !window.confirm(
        `Regenerate pass key for ${team.name}? The old key (${team.passKey}) will stop working immediately.`
      )
    ) {
      return;
    }
    try {
      const updated = await regenerateTeamKey(team._id);
      toast.success(`New pass key for ${updated.name}: ${updated.passKey}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRevokeTeamKey = async (team) => {
    if (!window.confirm(`Revoke pass key for ${team.name}? Owners won't be able to join with it.`)) {
      return;
    }
    try {
      await revokeTeamKey(team._id);
      toast.success(`Pass key revoked for ${team.name}.`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async (team) => {
    if (!window.confirm(`Remove team "${team.name}" from this auction?`)) return;
    try {
      await deleteTeam(team._id);
      toast.success(`Removed ${team.name}.`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <AuctionLayout>
      <div className="space-y-6">
        {/* Auction-level pass key + Owner Join Link banner */}
        {currentAuction && (
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F5B301]/35 bg-[#161616] p-5 lg:flex-row lg:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5B301] text-[#0A0A0A]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#F5B301]">
                  Auction-Level Pass Key &amp; Owner Join Link
                </p>
                <p className="mt-0.5 text-sm text-[#A8A8A8]">
                  Share <strong className="font-mono text-[#FFFFFF]">{currentAuction.passKey}</strong>{' '}
                  or the Owner Join Link below so owners can pick a team and submit their details.
                </p>
                <p className="mt-1 font-mono text-xs text-[#F5B301]">
                  {buildInviteLink(currentAuction.passKey)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap shrink-0 items-center gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(buildInviteLink(currentAuction.passKey));
                  toast.success('Copied Owner Join Link!');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B301] px-3.5 py-2 text-xs font-bold text-[#0A0A0A] hover:opacity-90"
              >
                <Link2 className="h-3.5 w-3.5" />
                Copy Owner Join Link
              </button>
              <button
                onClick={() => copyKey('auction', currentAuction.passKey)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
              >
                <Copy className="h-3.5 w-3.5 text-[#F5B301]" />
                Copy Key
              </button>
              <button
                onClick={async () => {
                  if (
                    !window.confirm(
                      'Regenerate the auction-level pass key? The old key will stop working.'
                    )
                  ) {
                    return;
                  }
                  try {
                    const updated = await regenerateAuctionKey(auctionId);
                    toast.success(`Auction key updated: ${updated.passKey}`);
                  } catch (err) {
                    toast.error(err.message);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#A8A8A8] hover:border-[#F5B301] hover:text-[#FFFFFF]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate
              </button>
            </div>
          </div>
        )}

        {/* Header + Add Team */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl tracking-wide text-[#FFFFFF]">
              FRANCHISES &amp; PASS KEYS ({teams.length})
            </h2>
            <p className="text-xs text-[#A8A8A8]">
              Every team gets an auto-generated unique pass key. Regenerate or revoke anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {teams.length > 0 && (
              <button
                onClick={copyAllInvites}
                className="inline-flex items-center gap-2 rounded-xl border border-[#2B2B2B] bg-[#161616] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
              >
                <Copy className="h-4 w-4 text-[#F5B301]" />
                Copy all invites
              </button>
            )}
            <button
              onClick={() => setRequestsOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#2B2B2B] bg-[#161616] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
            >
              <UserCheck className="h-4 w-4 text-[#F5B301]" />
              Join Requests
              {pendingRequestsCount > 0 && (
                <span className="rounded-full bg-[#F5B301] px-2 py-0.5 text-[11px] font-bold text-[#0A0A0A]">
                  {pendingRequestsCount}
                </span>
              )}
            </button>
            <button
              onClick={openAddModal}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A] hover:opacity-90"
            >
              <Plus className="h-4 w-4" />
              Add Team
            </button>
          </div>
        </div>

        {loadingTeams ? (
          <LoadingSpinner label="Loading teams..." />
        ) : teams.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#2B2B2B] bg-[#161616] p-12 text-center">
            <Shield className="mx-auto h-10 w-10 text-[#F5B301]" />
            <h3 className="mt-3 font-display text-2xl text-[#FFFFFF]">NO TEAMS ADDED YET</h3>
            <p className="mt-1 text-sm text-[#A8A8A8]">
              Add your tournament franchises to auto-generate their pass keys and starting purses.
            </p>
            <button
              onClick={openAddModal}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A]"
            >
              <Plus className="h-4 w-4" />
              Add First Team
            </button>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {teams.map((team) => (
              <div
                key={team._id}
                className="flex flex-col justify-between rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5"
                style={{ borderTopWidth: '3px', borderTopColor: team.color || '#F5B301' }}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {team.logo ? (
                        <img
                          src={resolveMediaUrl(team.logo)}
                          alt={team.name}
                          className="h-12 w-12 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] font-display text-xl"
                          style={{ color: team.color || '#F5B301' }}
                        >
                          {team.shortName || team.name.slice(0, 3).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <h3 className="font-display text-2xl leading-none tracking-wide text-[#FFFFFF]">
                          {team.name}
                        </h3>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[#0A0A0A] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A8A8A8]">
                            {team.shortName || 'TEAM'}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                              team.joinStatus === 'approved'
                                ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                : team.joinStatus === 'pending'
                                ? 'bg-[#F5B301]/15 text-[#F5B301]'
                                : team.joinStatus === 'rejected' || team.joinStatus === 'removed'
                                ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                : 'bg-[#2B2B2B] text-[#A8A8A8]'
                            }`}
                          >
                            {formatJoinStatusLabel(team)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => downloadTeamCardPng({ team, auction: currentAuction })}
                        title="Download PNG Team Card"
                        className="rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] p-1.5 text-[#A8A8A8] hover:border-[#F5B301] hover:text-[#F5B301]"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => openEditModal(team)}
                        title="Edit team"
                        className="rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] p-1.5 text-[#A8A8A8] hover:border-[#F5B301] hover:text-[#FFFFFF]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(team)}
                        title="Delete team"
                        className="rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] p-1.5 text-[#A8A8A8] hover:border-[#EF4444] hover:text-[#EF4444]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {(team.ownerName || team.captainName) && (
                    <div className="mt-3 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs text-[#A8A8A8]">
                      Owner: <strong className="text-[#FFFFFF]">{team.ownerName || '—'}</strong> ·
                      Captain: <strong className="text-[#FFFFFF]">{team.captainName || '—'}</strong>
                      {team.ownerPhone && (
                        <span className="block text-[11px] text-[#F5B301]">
                          Phone: {team.ownerPhone}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">
                        Purse Remaining
                      </p>
                      <p className="mt-0.5 font-display text-2xl text-[#F5B301]">
                        {formatCurrency(team.purseRemaining)}
                      </p>
                    </div>
                    <div className="border-l border-[#2B2B2B] pl-3">
                      <p className="text-[10px] uppercase tracking-wider text-[#A8A8A8]">Squad</p>
                      <p className="mt-0.5 inline-flex items-center gap-1 font-display text-2xl text-[#FFFFFF]">
                        <Users className="h-4 w-4 text-[#F5B301]" />
                        {team.players?.length ?? 0}
                        {currentAuction ? ` / ${currentAuction.maxSquad}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Team Pass Key + Invite Controls */}
                <div className="mt-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-[#A8A8A8]">
                      Team Pass Key
                    </span>
                    {team.keyRevoked || !team.passKey ? (
                      <span className="text-xs font-semibold text-[#EF4444]">REVOKED</span>
                    ) : (
                      <button
                        onClick={() => copyKey(team.name, team.passKey)}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#F5B301] hover:underline"
                      >
                        {team.passKey}
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {!team.keyRevoked && team.passKey && (
                    <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-[#2B2B2B] pt-2.5">
                      <button
                        type="button"
                        onClick={() => copyInviteLink(team)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#2B2B2B] bg-[#161616] px-2 py-1.5 text-[11px] font-medium text-[#FFFFFF] hover:border-[#F5B301]"
                        title="Copy Invite Link"
                      >
                        <Link2 className="h-3 w-3 text-[#F5B301]" />
                        Invite
                      </button>
                      <button
                        type="button"
                        onClick={() => openWhatsAppInvite(team)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#22C55E]/35 bg-[#22C55E]/10 px-2 py-1.5 text-[11px] font-medium text-[#22C55E] hover:bg-[#22C55E]/20"
                        title="Share on WhatsApp"
                      >
                        <MessageCircle className="h-3 w-3" />
                        WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrTeam(team)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#2B2B2B] bg-[#161616] px-2 py-1.5 text-[11px] font-medium text-[#FFFFFF] hover:border-[#F5B301]"
                        title="Show Invite QR"
                      >
                        <QrCode className="h-3 w-3 text-[#F5B301]" />
                        Show QR
                      </button>
                    </div>
                  )}

                  <div className="mt-2 flex items-center gap-2 border-t border-[#2B2B2B] pt-2">
                    <button
                      onClick={() => handleRegenerateTeamKey(team)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#2B2B2B] bg-[#161616] px-2.5 py-1.5 text-xs font-medium text-[#FFFFFF] hover:border-[#F5B301]"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#F5B301]" />
                      {team.keyRevoked ? 'Issue New Key' : 'Regenerate'}
                    </button>
                    {!team.keyRevoked && team.passKey && (
                      <button
                        onClick={() => handleRevokeTeamKey(team)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#2B2B2B] bg-[#161616] px-2.5 py-1.5 text-xs font-medium text-[#EF4444] hover:border-[#EF4444]"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Team Invite QR Modal */}
      <Modal
        open={Boolean(qrTeam)}
        onClose={() => setQrTeam(null)}
        title={qrTeam ? `${qrTeam.name} INVITE QR` : 'TEAM INVITE QR'}
        subtitle="Scan with a phone camera to open the pre-filled Owner Join page."
      >
        {qrTeam && (
          <div className="flex flex-col items-center text-center">
            <div ref={qrCanvasWrapRef} className="rounded-2xl bg-[#FFFFFF] p-4">
              <QRCodeCanvas value={buildInviteLink(qrTeam.passKey)} size={210} includeMargin />
            </div>
            <p className="mt-3 font-mono text-sm font-bold text-[#F5B301]">{qrTeam.passKey}</p>
            <p className="mt-1 break-all font-mono text-[11px] text-[#A8A8A8]">
              {buildInviteLink(qrTeam.passKey)}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={downloadQrPng}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B301] px-4 py-2 text-xs font-bold text-[#0A0A0A]"
              >
                <Download className="h-3.5 w-3.5" />
                Download QR PNG
              </button>
              <button
                type="button"
                onClick={() => copyInviteLink(qrTeam)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
              >
                <Copy className="h-3.5 w-3.5 text-[#F5B301]" />
                Copy Invite Link
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Join Requests Modal */}
      <Modal
        open={requestsOpen}
        onClose={() => setRequestsOpen(false)}
        title="OWNER JOIN REQUESTS"
        subtitle="Approve, reject, edit details, or remove active owners."
      >
        <JoinRequestsPanel
          auctionId={auctionId}
          refreshSignal={requestsRefreshSignal}
          onUpdated={(data) => {
            setPendingRequestsCount(data.pendingCount || 0);
            fetchTeams(auctionId).catch(() => {});
          }}
        />
      </Modal>

      {/* Add / Edit Team Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTeam ? 'EDIT TEAM' : 'ADD NEW TEAM'}
        subtitle={
          editingTeam
            ? 'Update team branding details.'
            : 'A unique owner pass key will be generated automatically.'
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
              Team Name *
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Royal Strikers"
              className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Short Code (2-6 chars)
              </label>
              <input
                type="text"
                maxLength={6}
                value={shortName}
                onChange={(e) => setShortName(e.target.value.toUpperCase())}
                placeholder="e.g. RST"
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm uppercase text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Accent Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] p-1"
                />
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  pattern="^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$"
                  className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 font-mono text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {TEAM_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setColor(preset)}
                    className={`h-5 w-5 rounded-full border ${
                      color.toUpperCase() === preset ? 'border-[#FFFFFF] scale-110' : 'border-[#2B2B2B]'
                    }`}
                    style={{ backgroundColor: preset }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
              Team Logo (optional)
            </label>
            <div className="flex items-center gap-4">
              {logoPreview ? (
                <img
                  src={logoPreview}
                  alt="Preview"
                  className="h-14 w-14 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-dashed border-[#2B2B2B] bg-[#0A0A0A] text-xs text-[#A8A8A8]">
                  LOGO
                </div>
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]">
                <Upload className="h-4 w-4 text-[#F5B301]" />
                {logoFile ? logoFile.name : 'Upload Crest'}
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-[#2B2B2B] pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm font-medium text-[#A8A8A8] hover:text-[#FFFFFF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A] disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingTeam ? 'Save Team' : 'Add Team'}
            </button>
          </div>
        </form>
      </Modal>
    </AuctionLayout>
  );
}
