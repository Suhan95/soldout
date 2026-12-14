import { useEffect, useState } from 'react';
import { Check, X, Edit3, UserX, Phone, Clock, Shield, Save } from 'lucide-react';
import { api, resolveMediaUrl } from '../api/client';
import { useToastStore } from '../store/toastStore';
import LoadingSpinner from './LoadingSpinner';

export default function JoinRequestsPanel({ auctionId, onUpdated, refreshSignal = 0 }) {
  const toast = useToastStore();
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [teams, setTeams] = useState([]);
  const [busyId, setBusyId] = useState('');

  const [rejectingId, setRejectingId] = useState('');
  const [rejectReason, setRejectReason] = useState('');

  const [editingId, setEditingId] = useState('');
  const [editForm, setEditForm] = useState({ ownerName: '', captainName: '', ownerPhone: '' });

  const loadRequests = async () => {
    try {
      const res = await api.get(`/auctions/${auctionId}/join-requests`);
      setRequests(res.data.data.requests || []);
      setTeams(res.data.data.teams || []);
      onUpdated?.(res.data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (auctionId) loadRequests();
  }, [auctionId, refreshSignal]);

  const handleApprove = async (reqDoc) => {
    setBusyId(reqDoc.requestId);
    try {
      await api.post(`/auctions/${auctionId}/join-requests/${reqDoc.requestId}/approve`);
      toast.success(`Approved ${reqDoc.ownerName} for ${reqDoc.team?.name || 'Team'}`);
      await loadRequests();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleRejectSubmit = async (reqDoc) => {
    setBusyId(reqDoc.requestId);
    try {
      await api.post(`/auctions/${auctionId}/join-requests/${reqDoc.requestId}/reject`, {
        reason: rejectReason.trim(),
      });
      toast.success(`Rejected request from ${reqDoc.ownerName}`);
      setRejectingId('');
      setRejectReason('');
      await loadRequests();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const startEdit = (reqDoc) => {
    setEditingId(reqDoc.requestId);
    setEditForm({
      ownerName: reqDoc.ownerName || '',
      captainName: reqDoc.captainName || '',
      ownerPhone: reqDoc.ownerPhone || '',
    });
  };

  const handleSaveEdit = async (reqDoc) => {
    setBusyId(reqDoc.requestId);
    try {
      await api.put(`/auctions/${auctionId}/join-requests/${reqDoc.requestId}`, editForm);
      toast.success('Updated owner & captain details');
      setEditingId('');
      await loadRequests();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleRemoveTeamOwner = async (team) => {
    if (!window.confirm(`Remove/kick active owner from "${team.name}"?`)) return;
    setBusyId(team._id);
    try {
      await api.post(`/auctions/${auctionId}/teams/${team._id}/remove-owner`);
      toast.success(`Removed owner from ${team.name}. Team is free to rejoin.`);
      await loadRequests();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  if (loading) return <LoadingSpinner label="Loading owner join requests..." />;

  const pending = requests.filter((r) => r.status === 'pending');
  const approvedTeams = teams.filter((t) => t.joinStatus === 'approved');
  const history = requests.filter((r) => r.status !== 'pending');

  return (
    <div className="space-y-6">
      {/* Pending Requests */}
      <div>
        <div className="flex items-center justify-between">
          <h4 className="font-display text-2xl tracking-wide text-[#F5B301]">
            PENDING REQUESTS ({pending.length})
          </h4>
        </div>

        {pending.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-[#2B2B2B] bg-[#0A0A0A] p-4 text-center text-xs text-[#A8A8A8]">
            No pending join requests right now.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {pending.map((reqDoc) => (
              <div
                key={reqDoc._id}
                className="rounded-xl border border-[#F5B301]/50 bg-[#0A0A0A] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {reqDoc.ownerPhoto ? (
                      <img
                        src={resolveMediaUrl(reqDoc.ownerPhoto)}
                        alt={reqDoc.ownerName}
                        className="h-11 w-11 rounded-xl border border-[#2B2B2B] object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#2B2B2B] bg-[#161616] font-display text-lg text-[#F5B301]">
                        {reqDoc.ownerName?.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#FFFFFF]">
                          {reqDoc.team?.name || 'Team'}
                        </span>
                        <span className="rounded-full bg-[#F5B301]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#F5B301]">
                          Pending
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#A8A8A8]">
                        Owner: <strong className="text-[#FFFFFF]">{reqDoc.ownerName}</strong> ·
                        Captain: <strong className="text-[#FFFFFF]">{reqDoc.captainName}</strong>
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[#A8A8A8]">
                        {reqDoc.ownerPhone && (
                          <span className="inline-flex items-center gap-1 text-[#F5B301]">
                            <Phone className="h-3 w-3" />
                            {reqDoc.ownerPhone}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(reqDoc.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {reqDoc.captainPhoto && (
                    <img
                      src={resolveMediaUrl(reqDoc.captainPhoto)}
                      alt={reqDoc.captainName}
                      title={`Captain: ${reqDoc.captainName}`}
                      className="h-10 w-10 rounded-lg border border-[#2B2B2B] object-cover"
                    />
                  )}
                </div>

                {/* Inline Edit */}
                {editingId === reqDoc.requestId && (
                  <div className="mt-3 grid gap-2 rounded-xl border border-[#2B2B2B] bg-[#161616] p-3 sm:grid-cols-3">
                    <input
                      type="text"
                      value={editForm.ownerName}
                      onChange={(e) => setEditForm((f) => ({ ...f, ownerName: e.target.value }))}
                      placeholder="Owner name"
                      className="rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] px-2.5 py-1.5 text-xs text-[#FFFFFF]"
                    />
                    <input
                      type="text"
                      value={editForm.captainName}
                      onChange={(e) => setEditForm((f) => ({ ...f, captainName: e.target.value }))}
                      placeholder="Captain name"
                      className="rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] px-2.5 py-1.5 text-xs text-[#FFFFFF]"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={editForm.ownerPhone}
                        onChange={(e) => setEditForm((f) => ({ ...f, ownerPhone: e.target.value }))}
                        placeholder="Phone"
                        className="flex-1 rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] px-2.5 py-1.5 text-xs text-[#FFFFFF]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(reqDoc)}
                        className="rounded-lg bg-[#F5B301] px-2.5 py-1.5 text-xs font-bold text-[#0A0A0A]"
                      >
                        <Save className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Reject Reason Input */}
                {rejectingId === reqDoc.requestId && (
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Optional rejection reason..."
                      className="flex-1 rounded-lg border border-[#EF4444]/40 bg-[#161616] px-3 py-1.5 text-xs text-[#FFFFFF]"
                    />
                    <button
                      type="button"
                      disabled={busyId === reqDoc.requestId}
                      onClick={() => handleRejectSubmit(reqDoc)}
                      className="rounded-lg bg-[#EF4444] px-3 py-1.5 text-xs font-bold text-[#FFFFFF]"
                    >
                      Confirm Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectingId('')}
                      className="rounded-lg border border-[#2B2B2B] px-2.5 py-1.5 text-xs text-[#A8A8A8]"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="mt-3 flex flex-wrap gap-2 border-t border-[#2B2B2B] pt-3">
                  <button
                    type="button"
                    disabled={busyId === reqDoc.requestId}
                    onClick={() => handleApprove(reqDoc)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#22C55E] px-3.5 py-1.5 text-xs font-bold text-[#0A0A0A] hover:opacity-90 disabled:opacity-40"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === reqDoc.requestId}
                    onClick={() => {
                      setRejectingId(reqDoc.requestId);
                      setRejectReason('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#EF4444]/50 bg-[#EF4444]/10 px-3 py-1.5 text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444] hover:text-[#FFFFFF]"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(reqDoc)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2B2B2B] bg-[#161616] px-3 py-1.5 text-xs font-medium text-[#A8A8A8] hover:text-[#FFFFFF]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Approved Teams (Remove / Kick) */}
      <div>
        <h4 className="font-display text-xl tracking-wide text-[#22C55E]">
          APPROVED TEAM OWNERS ({approvedTeams.length})
        </h4>
        {approvedTeams.length === 0 ? (
          <p className="mt-2 text-xs text-[#A8A8A8]">No approved owners yet.</p>
        ) : (
          <div className="mt-2 space-y-2">
            {approvedTeams.map((t) => (
              <div
                key={t._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#22C55E]/30 bg-[#0A0A0A] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <Shield className="h-4 w-4 text-[#22C55E]" />
                  <div>
                    <p className="text-sm font-semibold text-[#FFFFFF]">{t.name}</p>
                    <p className="text-xs text-[#A8A8A8]">
                      Owner: {t.ownerName || '—'} · Captain: {t.captainName || '—'}
                      {t.ownerPhone ? ` · ${t.ownerPhone}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === t._id}
                  onClick={() => handleRemoveTeamOwner(t)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-2.5 py-1 text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444] hover:text-[#FFFFFF]"
                >
                  <UserX className="h-3.5 w-3.5" />
                  Remove / Kick
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent History */}
      {history.length > 0 && (
        <div>
          <h4 className="font-display text-lg tracking-wide text-[#A8A8A8]">RECENT HISTORY</h4>
          <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {history.slice(0, 10).map((h) => (
              <div
                key={h._id}
                className="flex items-center justify-between rounded-lg border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-1.5 text-xs"
              >
                <span className="text-[#A8A8A8]">
                  <strong className="text-[#FFFFFF]">{h.ownerName}</strong> ({h.team?.name})
                </span>
                <span
                  className={`font-semibold uppercase ${
                    h.status === 'approved'
                      ? 'text-[#22C55E]'
                      : h.status === 'rejected' || h.status === 'removed'
                      ? 'text-[#EF4444]'
                      : 'text-[#A8A8A8]'
                  }`}
                >
                  {h.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
