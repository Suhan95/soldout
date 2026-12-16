import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { io } from 'socket.io-client';
import {
  KeyRound,
  Shield,
  ArrowRight,
  ArrowLeft,
  Upload,
  Clock,
  XCircle,
  User,
  Phone,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  LogIn,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../api/client';
import { formatDate } from '../utils/format';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;
const HAS_SOCKET_SERVER =
  Boolean(import.meta.env.VITE_SOCKET_URL) ||
  (typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname));

export default function OwnerJoinPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToastStore();
  const { user } = useAuthStore();

  const urlKey = (searchParams.get('key') || '').trim().toUpperCase();

  const [step, setStep] = useState('key'); // key | select_team | details | waiting | rejected
  const [passKey, setPassKey] = useState(urlKey);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [auction, setAuction] = useState(null);
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [requestAnyway, setRequestAnyway] = useState(false);
  const [returningSession, setReturningSession] = useState(null);

  // Details form
  const [ownerName, setOwnerName] = useState('');
  const [captainName, setCaptainName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPhoto, setOwnerPhoto] = useState(null);
  const [ownerPhotoPreview, setOwnerPhotoPreview] = useState('');
  const [captainPhoto, setCaptainPhoto] = useState(null);
  const [captainPhotoPreview, setCaptainPhotoPreview] = useState('');
  const [teamLogoFile, setTeamLogoFile] = useState(null);
  const [teamLogoPreview, setTeamLogoPreview] = useState('');

  // Waiting / Approval state
  const [requestId, setRequestId] = useState('');
  const [isSecondDevice, setIsSecondDevice] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  const completeEntry = useCallback(
    ({ auctionId, teamId, ownerToken, teamName, reqId }) => {
      localStorage.removeItem('soldout_pending_request');
      localStorage.setItem(
        'soldout_owner_session',
        JSON.stringify({
          auctionId,
          teamId,
          requestId: reqId || '',
          ownerToken,
          teamName,
        })
      );
      toast.success(`Approved! Welcome to ${teamName}`);
      navigate(`/owner/${auctionId}/${teamId}`, { replace: true });
    },
    [navigate, toast]
  );

  const runValidateKey = useCallback(async (rawKey) => {
    const normalized = String(rawKey || '').trim().toUpperCase();
    if (!normalized) return;

    setError('');
    setLoading(true);
    setRequestAnyway(false);
    try {
      const res = await api.post('/join/validate', { passKey: normalized });
      const data = res.data.data;
      setAuction(data.auction);
      if (data.mode === 'select_team') {
        setTeams(data.teams || []);
        setStep('select_team');
      } else {
        setSelectedTeam(data.team);
        setStep('details');
      }
    } catch (err) {
      setError(err.message);
      setStep('key');
    } finally {
      setLoading(false);
    }
  }, []);

  // Pre-fill owner name from logged-in account if available
  useEffect(() => {
    if (user?.name && !ownerName) {
      setOwnerName(user.name);
    }
  }, [user?.name]);

  // Check returning approved owner session on this device
  useEffect(() => {
    const raw = localStorage.getItem('soldout_owner_session');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.requestId && parsed?.ownerToken) {
        api
          .get('/join/status', { params: { requestId: parsed.requestId } })
          .then((res) => {
            const d = res.data.data;
            if (d.status === 'approved' && d.ownerToken) {
              setReturningSession({
                auctionId: d.auction._id,
                auctionName: d.auction.name,
                teamId: d.team._id,
                teamName: d.team.name,
                ownerToken: d.ownerToken,
                requestId: d.requestId,
              });
            } else {
              localStorage.removeItem('soldout_owner_session');
            }
          })
          .catch(() => {});
      }
    } catch {
      // ignore
    }
  }, []);

  // Restore pending request on refresh OR auto-validate ?key=XXXX
  useEffect(() => {
    const saved = localStorage.getItem('soldout_pending_request');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.requestId && (!urlKey || parsed.passKey === urlKey)) {
          setRequestId(parsed.requestId);
          if (parsed.passKey) setPassKey(parsed.passKey);

          api
            .get('/join/status', { params: { requestId: parsed.requestId } })
            .then((res) => {
              const d = res.data.data;
              setAuction(d.auction);
              setSelectedTeam(d.team);
              if (d.request) {
                setOwnerName(d.request.ownerName || '');
                setCaptainName(d.request.captainName || '');
              }
              if (d.status === 'approved' && d.ownerToken) {
                completeEntry({
                  auctionId: d.auction._id,
                  teamId: d.team._id,
                  ownerToken: d.ownerToken,
                  teamName: d.team.name,
                  reqId: d.requestId,
                });
              } else if (d.status === 'rejected') {
                setRejectionReason(d.rejectionReason || 'Rejected by organizer.');
                setStep('rejected');
              } else if (d.status === 'removed') {
                localStorage.removeItem('soldout_pending_request');
                if (urlKey) runValidateKey(urlKey);
              } else {
                setStep('waiting');
              }
            })
            .catch(() => {
              localStorage.removeItem('soldout_pending_request');
              if (urlKey) runValidateKey(urlKey);
            });
          return;
        }
      } catch {
        localStorage.removeItem('soldout_pending_request');
      }
    }

    if (urlKey) {
      setPassKey(urlKey);
      runValidateKey(urlKey);
    }
  }, [urlKey, completeEntry, runValidateKey]);

  // Socket.IO + polling fallback watcher while waiting for approval
  useEffect(() => {
    if (step !== 'waiting' || !requestId) return undefined;

    const checkStatus = () => {
      api
        .get('/join/status', { params: { requestId } })
        .then((res) => {
          const d = res.data.data;
          if (d.status === 'approved' && d.ownerToken) {
            completeEntry({
              auctionId: d.auction._id,
              teamId: d.team._id,
              ownerToken: d.ownerToken,
              teamName: d.team.name,
              reqId: d.requestId,
            });
          } else if (d.status === 'rejected') {
            setRejectionReason(d.rejectionReason || 'Rejected by organizer.');
            setStep('rejected');
          }
        })
        .catch(() => {});
    };

    const pollTimer = setInterval(checkStatus, 4000);

    if (!HAS_SOCKET_SERVER) {
      return () => clearInterval(pollTimer);
    }

    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });

    socket.on('connect', () => {
      socket.emit('join:watchRequest', { requestId });
      checkStatus();
    });

    socket.on('owner:approved', (payload) => {
      if (payload?.requestId === requestId && payload?.ownerToken) {
        completeEntry({
          auctionId: payload.auctionId,
          teamId: payload.teamId,
          ownerToken: payload.ownerToken,
          teamName: payload.team?.name || selectedTeam?.name || 'Team',
          reqId: requestId,
        });
      }
    });

    socket.on('owner:rejected', (payload) => {
      if (payload?.requestId === requestId) {
        setRejectionReason(payload.reason || 'Rejected by organizer.');
        setStep('rejected');
      }
    });

    return () => {
      clearInterval(pollTimer);
      socket.disconnect();
    };
  }, [step, requestId, completeEntry, selectedTeam?.name]);

  const handleValidateSubmit = (e) => {
    e.preventDefault();
    runValidateKey(passKey);
  };

  const handlePickTeam = (team) => {
    setSelectedTeam(team);
    setRequestAnyway(false);
    setError('');
    setStep('details');
  };

  const handlePhotoPick = (setterFile, setterPreview) => (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setterFile(file);
    setterPreview(URL.createObjectURL(file));
  };

  const handleSubmitDetails = async (e) => {
    e.preventDefault();
    if (!selectedTeam) return;

    setError('');
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('passKey', passKey.trim().toUpperCase());
      formData.append('teamId', selectedTeam._id);
      formData.append('ownerName', ownerName.trim());
      formData.append('captainName', captainName.trim());
      if (ownerPhone.trim()) formData.append('ownerPhone', ownerPhone.trim());
      if (requestId) formData.append('existingRequestId', requestId);
      if (ownerPhoto) formData.append('ownerPhoto', ownerPhoto);
      if (captainPhoto) formData.append('captainPhoto', captainPhoto);
      if (teamLogoFile && auction?.settings?.allowOwnerTeamLogo) {
        formData.append('logo', teamLogoFile);
      }

      const res = await api.post('/join/request', formData);
      const data = res.data.data;

      if (data.status === 'approved' && data.ownerToken) {
        completeEntry({
          auctionId: data.auction._id,
          teamId: data.team._id,
          ownerToken: data.ownerToken,
          teamName: data.team.name,
          reqId: data.requestId,
        });
        return;
      }

      setRequestId(data.requestId);
      setIsSecondDevice(Boolean(data.isSecondDevice));
      localStorage.setItem(
        'soldout_pending_request',
        JSON.stringify({
          requestId: data.requestId,
          passKey: passKey.trim().toUpperCase(),
        })
      );
      setStep('waiting');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelWaiting = () => {
    localStorage.removeItem('soldout_pending_request');
    setRequestId('');
    setRejectionReason('');
    setRequestAnyway(false);
    setStep('key');
  };

  const isTeamAlreadyClaimed = Boolean(
    selectedTeam && selectedTeam.joinStatus === 'approved' && selectedTeam.claimed
  );
  const currentJoinRedirect = `/join${passKey.trim() ? `?key=${encodeURIComponent(passKey.trim().toUpperCase())}` : ''}`;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-80px)] max-w-xl items-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full rounded-2xl border border-[#E2E2E2] bg-[#FFFFFF] p-6 shadow-2xl sm:p-8 dark:border-[#2B2B2B] dark:bg-[#161616]"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5B301] text-[#0A0A0A]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-3xl tracking-wide text-[#0A0A0A] dark:text-[#FFFFFF]">
              JOIN AUCTION AS OWNER
            </h1>
            <p className="text-xs text-[#5F5F5F] dark:text-[#A8A8A8]">
              {step === 'key' && 'Enter your team pass key to preview the auction and team'}
              {step === 'select_team' && 'Choose your franchise'}
              {step === 'details' && 'Enter owner & captain details for organizer approval'}
              {step === 'waiting' && 'Waiting for organizer approval'}
              {step === 'rejected' && 'Join request declined — update details to resubmit'}
            </p>
          </div>
        </div>

        {/* Returning Approved Session Banner */}
        {returningSession && step !== 'waiting' && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 p-3.5">
            <div className="flex items-center gap-2.5 text-xs">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22C55E]" />
              <div>
                <p className="font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Returning session found: {returningSession.teamName}
                </p>
                <p className="text-[#5F5F5F] dark:text-[#A8A8A8]">
                  {returningSession.auctionName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                completeEntry({
                  auctionId: returningSession.auctionId,
                  teamId: returningSession.teamId,
                  ownerToken: returningSession.ownerToken,
                  teamName: returningSession.teamName,
                  reqId: returningSession.requestId,
                })
              }
              className="rounded-lg bg-[#22C55E] px-3 py-1.5 text-xs font-bold text-[#0A0A0A]"
            >
              Resume Dashboard
            </button>
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#EF4444]">
            {error}
          </div>
        )}

        {/* STEP 1: ENTER TEAM PASS KEY */}
        {step === 'key' && (
          <form onSubmit={handleValidateSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5F5F5F] dark:text-[#A8A8A8]">
                Enter your team pass key
              </label>
              <input
                type="text"
                required
                value={passKey}
                onChange={(e) => setPassKey(e.target.value.replace(/\s+/g, '').toUpperCase())}
                placeholder="e.g. TEAM-RST001"
                className="w-full rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] px-4 py-3 font-mono text-base font-bold uppercase tracking-wider text-[#855800] placeholder-[#5F5F5F]/50 focus:border-[#F5B301] focus:outline-none dark:border-[#2B2B2B] dark:bg-[#0A0A0A] dark:text-[#F5B301] dark:placeholder-[#A8A8A8]/40"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !passKey.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F5B301] py-3 text-sm font-bold text-[#0A0A0A] hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Validating Key...' : 'Validate Pass Key'}
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] p-3.5 text-xs text-[#5F5F5F] dark:border-[#2B2B2B] dark:bg-[#0A0A0A] dark:text-[#A8A8A8]">
              <p className="font-semibold text-[#855800] dark:text-[#F5B301]">Demo Seed Keys</p>
              <p className="mt-1">
                Team Key: <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">TEAM-RST001</span> ·
                Auction Key:{' '}
                <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">AUC-SPL26A</span>
              </p>
            </div>
          </form>
        )}

        {/* STEP 1B: SELECT TEAM (AUCTION KEY) */}
        {step === 'select_team' && (
          <div className="mt-6 space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] p-3.5 dark:border-[#2B2B2B] dark:bg-[#0A0A0A]">
              {auction?.logo && (
                <img
                  src={resolveMediaUrl(auction.logo)}
                  alt={auction.name}
                  className="h-11 w-11 rounded-lg border border-[#2B2B2B] object-cover"
                />
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#855800] dark:text-[#F5B301]">
                  {auction?.name}
                </p>
                <p className="text-xs text-[#5F5F5F] dark:text-[#A8A8A8]">
                  {formatDate(auction?.date)} · Select your franchise below
                </p>
              </div>
            </div>

            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {teams.map((t) => (
                <button
                  key={t._id}
                  type="button"
                  disabled={loading || t.keyRevoked}
                  onClick={() => handlePickTeam(t)}
                  style={{ borderLeftWidth: '4px', borderLeftColor: t.color || '#F5B301' }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] px-4 py-3 text-left hover:border-[#F5B301] disabled:opacity-40 dark:border-[#2B2B2B] dark:bg-[#0A0A0A]"
                >
                  <div className="flex items-center gap-3">
                    <Shield className="h-4 w-4 text-[#855800] dark:text-[#F5B301]" />
                    <div>
                      <p className="font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">{t.name}</p>
                      <p className="text-xs text-[#5F5F5F] dark:text-[#A8A8A8]">
                        {t.joinStatus === 'approved'
                          ? `Already claimed (Owner: ${t.ownerName || 'Active'})`
                          : t.joinStatus === 'pending'
                          ? 'Approval pending'
                          : 'Available'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#855800] dark:text-[#F5B301]" />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setStep('key')}
              className="w-full rounded-xl border border-[#E2E2E2] py-2 text-xs text-[#5F5F5F] hover:text-[#0A0A0A] dark:border-[#2B2B2B] dark:text-[#A8A8A8] dark:hover:text-[#FFFFFF]"
            >
              Use a Different Pass Key
            </button>
          </div>
        )}

        {/* STEP 2: AUCTION/TEAM PREVIEW + OWNER & CAPTAIN DETAILS FORM */}
        {step === 'details' && selectedTeam && (
          <div className="mt-6 space-y-4">
            {/* Auction + Team Preview Card */}
            <div
              className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] p-4 dark:border-[#2B2B2B] dark:bg-[#0A0A0A]"
              style={{ borderLeftWidth: '4px', borderLeftColor: selectedTeam.color || '#F5B301' }}
            >
              <div className="flex items-center gap-3">
                {auction?.logo ? (
                  <img
                    src={resolveMediaUrl(auction.logo)}
                    alt={auction.name}
                    className="h-12 w-12 rounded-xl border border-[#2B2B2B] object-cover"
                  />
                ) : (
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#161616] font-display text-xl"
                    style={{ color: selectedTeam.color || '#F5B301' }}
                  >
                    {selectedTeam.shortName || selectedTeam.name?.slice(0, 3).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#855800] dark:text-[#F5B301]">
                    {auction?.name}
                  </p>
                  <p className="font-display text-2xl leading-none text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {selectedTeam.name}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#5F5F5F] dark:text-[#A8A8A8]">
                    <Calendar className="h-3 w-3" />
                    {formatDate(auction?.date)}
                  </p>
                </div>
              </div>
              {isTeamAlreadyClaimed && (
                <span className="shrink-0 rounded-full border border-[#F5B301]/40 bg-[#F5B301]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#855800] dark:text-[#F5B301]">
                  Claimed
                </span>
              )}
            </div>

            {/* Optional Sign In / Sign Up Return Link for Logged-Out Owners */}
            {!user && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] px-3.5 py-2.5 text-xs dark:border-[#2B2B2B] dark:bg-[#0A0A0A]">
                <span className="text-[#5F5F5F] dark:text-[#A8A8A8]">
                  Have a SOLDOUT account? Sign in &amp; return automatically.
                </span>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/login?redirect=${encodeURIComponent(currentJoinRedirect)}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#855800] hover:underline dark:text-[#F5B301]"
                  >
                    <LogIn className="h-3 w-3" />
                    Sign In
                  </Link>
                  <span className="text-[#5F5F5F]">·</span>
                  <Link
                    to={`/register?redirect=${encodeURIComponent(currentJoinRedirect)}`}
                    className="font-semibold text-[#0A0A0A] hover:underline dark:text-[#FFFFFF]"
                  >
                    Sign Up
                  </Link>
                </div>
              </div>
            )}

            {/* Claimed Team Explicit Prompt */}
            {isTeamAlreadyClaimed && !requestAnyway ? (
              <div className="space-y-4 rounded-xl border border-[#F5B301]/45 bg-[#F5B301]/10 p-4">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#855800] dark:text-[#F5B301]" />
                  <div className="text-xs">
                    <p className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      This team is already claimed
                    </p>
                    <p className="mt-1 text-[#5F5F5F] dark:text-[#A8A8A8]">
                      Active Owner: <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">{selectedTeam.ownerName || '—'}</strong> ·
                      Captain: <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">{selectedTeam.captainName || '—'}</strong>
                    </p>
                    <p className="mt-1 text-[#5F5F5F] dark:text-[#A8A8A8]">
                      You can still request access — the organizer will review and approve or deny
                      your request.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep(teams.length > 0 ? 'select_team' : 'key')}
                    className="rounded-xl border border-[#E2E2E2] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0A0A0A] dark:border-[#2B2B2B] dark:bg-[#0A0A0A] dark:text-[#FFFFFF]"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestAnyway(true)}
                    className="flex-1 rounded-xl bg-[#F5B301] px-4 py-2 text-xs font-bold text-[#0A0A0A]"
                  >
                    Request access anyway
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitDetails} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5F5F5F] dark:text-[#A8A8A8]">
                      Owner / Manager Name *
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5F5F5F] dark:text-[#A8A8A8]" />
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="e.g. Rajesh Kumar"
                        className="w-full rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] py-2.5 pr-3 pl-9 text-sm text-[#0A0A0A] focus:border-[#F5B301] focus:outline-none dark:border-[#2B2B2B] dark:bg-[#0A0A0A] dark:text-[#FFFFFF]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5F5F5F] dark:text-[#A8A8A8]">
                      Captain Name *
                    </label>
                    <div className="relative">
                      <Shield className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5F5F5F] dark:text-[#A8A8A8]" />
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={captainName}
                        onChange={(e) => setCaptainName(e.target.value)}
                        placeholder="e.g. Ravi Verma"
                        className="w-full rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] py-2.5 pr-3 pl-9 text-sm text-[#0A0A0A] focus:border-[#F5B301] focus:outline-none dark:border-[#2B2B2B] dark:bg-[#0A0A0A] dark:text-[#FFFFFF]"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5F5F5F] dark:text-[#A8A8A8]">
                    Phone Number (optional · organizer only)
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5F5F5F] dark:text-[#A8A8A8]" />
                    <input
                      type="tel"
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                      placeholder="For organizer contact only (never shown publicly)"
                      className="w-full rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] py-2.5 pr-3 pl-9 text-sm text-[#0A0A0A] placeholder-[#5F5F5F]/50 focus:border-[#F5B301] focus:outline-none dark:border-[#2B2B2B] dark:bg-[#0A0A0A] dark:text-[#FFFFFF] dark:placeholder-[#A8A8A8]/50"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] p-3 hover:border-[#F5B301] dark:border-[#2B2B2B] dark:bg-[#0A0A0A]">
                    {ownerPhotoPreview ? (
                      <img src={ownerPhotoPreview} alt="Owner" className="h-10 w-10 rounded-lg object-cover" />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-dashed border-[#E2E2E2] text-[#855800] dark:border-[#2B2B2B] dark:text-[#F5B301]">
                        <Upload className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        Owner Photo
                      </p>
                      <p className="truncate text-[11px] text-[#5F5F5F] dark:text-[#A8A8A8]">
                        {ownerPhoto ? ownerPhoto.name : 'Optional upload'}
                      </p>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoPick(setOwnerPhoto, setOwnerPhotoPreview)}
                      className="hidden"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] p-3 hover:border-[#F5B301] dark:border-[#2B2B2B] dark:bg-[#0A0A0A]">
                    {captainPhotoPreview ? (
                      <img src={captainPhotoPreview} alt="Captain" className="h-10 w-10 rounded-lg object-cover" />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-dashed border-[#E2E2E2] text-[#855800] dark:border-[#2B2B2B] dark:text-[#F5B301]">
                        <Upload className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        Captain Photo
                      </p>
                      <p className="truncate text-[11px] text-[#5F5F5F] dark:text-[#A8A8A8]">
                        {captainPhoto ? captainPhoto.name : 'Optional upload'}
                      </p>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoPick(setCaptainPhoto, setCaptainPhotoPreview)}
                      className="hidden"
                    />
                  </label>
                </div>

                {auction?.settings?.allowOwnerTeamLogo && (
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] p-3 hover:border-[#F5B301] dark:border-[#2B2B2B] dark:bg-[#0A0A0A]">
                    {teamLogoPreview ? (
                      <img src={teamLogoPreview} alt="Team Logo" className="h-10 w-10 rounded-lg object-cover" />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-dashed border-[#E2E2E2] text-[#855800] dark:border-[#2B2B2B] dark:text-[#F5B301]">
                        <Upload className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        Team Logo (Allowed by Host)
                      </p>
                      <p className="truncate text-[11px] text-[#5F5F5F] dark:text-[#A8A8A8]">
                        {teamLogoFile ? teamLogoFile.name : 'Optional custom logo'}
                      </p>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoPick(setTeamLogoFile, setTeamLogoPreview)}
                      className="hidden"
                    />
                  </label>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(teams.length > 0 ? 'select_team' : 'key')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] px-4 py-3 text-xs font-semibold text-[#5F5F5F] hover:text-[#0A0A0A] dark:border-[#2B2B2B] dark:bg-[#0A0A0A] dark:text-[#A8A8A8] dark:hover:text-[#FFFFFF]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#F5B301] py-3 text-sm font-bold text-[#0A0A0A] hover:opacity-90 disabled:opacity-50"
                  >
                    {loading ? 'Submitting Request...' : 'Request Entry to Auction'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* STEP 3: WAITING FOR ORGANIZER APPROVAL */}
        {step === 'waiting' && (
          <div className="mt-6 space-y-5 text-center">
            <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-[#F5B301]/25" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-[#F5B301]/50 bg-[#0A0A0A] text-[#F5B301]">
                <Clock className="h-9 w-9 animate-pulse" />
              </div>
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5B301]/40 bg-[#F5B301]/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#855800] dark:text-[#F5B301]">
                Pending Approval
              </span>
              <h2 className="mt-3 font-display text-3xl text-[#0A0A0A] dark:text-[#FFFFFF]">
                WAITING FOR ORGANIZER APPROVAL
              </h2>
              <p className="mt-1.5 text-sm text-[#5F5F5F] dark:text-[#A8A8A8]">
                Your request for <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">{selectedTeam?.name}</strong>{' '}
                (Owner: <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">{ownerName}</strong> · Captain:{' '}
                <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">{captainName}</strong>) has been sent.
              </p>
              {isSecondDevice && (
                <p className="mt-2 text-xs text-[#855800] dark:text-[#F5B301]">
                  Note: Another owner session is already active for this team. Organizer approval is
                  required.
                </p>
              )}
              <p className="mt-2 text-xs text-[#5F5F5F] dark:text-[#A8A8A8]">
                Keep this tab open — you will enter automatically as soon as the organizer approves.
              </p>
            </div>

            <button
              type="button"
              onClick={handleCancelWaiting}
              className="rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] px-4 py-2 text-xs font-semibold text-[#5F5F5F] hover:text-[#0A0A0A] dark:border-[#2B2B2B] dark:bg-[#0A0A0A] dark:text-[#A8A8A8] dark:hover:text-[#FFFFFF]"
            >
              Cancel &amp; Use Another Key
            </button>
          </div>
        )}

        {/* STEP 4: REJECTED */}
        {step === 'rejected' && (
          <div className="mt-6 space-y-5 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]">
              <XCircle className="h-8 w-8" />
            </div>
            <div>
              <span className="rounded-full border border-[#EF4444]/40 bg-[#EF4444]/15 px-3 py-1 text-xs font-bold uppercase text-[#EF4444]">
                Request Rejected
              </span>
              <h2 className="mt-3 font-display text-3xl text-[#0A0A0A] dark:text-[#FFFFFF]">
                ENTRY DECLINED
              </h2>
              <p className="mt-2 rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 p-3 text-sm text-[#EF4444]">
                {rejectionReason || 'The organizer declined your join request.'}
              </p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleCancelWaiting}
                className="flex-1 rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] py-2.5 text-xs font-semibold text-[#5F5F5F] dark:border-[#2B2B2B] dark:bg-[#0A0A0A] dark:text-[#A8A8A8]"
              >
                Use Different Key
              </button>
              <button
                type="button"
                onClick={() => {
                  setRequestAnyway(true);
                  setStep('details');
                }}
                className="flex-1 rounded-xl bg-[#F5B301] py-2.5 text-xs font-bold text-[#0A0A0A]"
              >
                Edit &amp; Resubmit
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
