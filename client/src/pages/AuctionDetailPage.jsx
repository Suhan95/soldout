import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Shield,
  Users,
  Eye,
  EyeOff,
  RefreshCw,
  ExternalLink,
  Globe,
  Lock,
  Copy,
  QrCode,
} from 'lucide-react';
import AuctionLayout from '../components/AuctionLayout';
import AuctionForm from '../components/AuctionForm';
import Modal from '../components/Modal';
import { useAuctionStore } from '../store/auctionStore';
import { useToastStore } from '../store/toastStore';
import { formatCurrency } from '../utils/format';

export default function AuctionDetailPage() {
  const { id } = useParams();
  const {
    currentAuction,
    currentStats,
    updateAuction,
    toggleOtherTeamPurses,
    togglePublicListing,
    regenerateAuctionKey,
  } = useAuctionStore();
  const toast = useToastStore();
  const [qrOpen, setQrOpen] = useState(false);

  const handleUpdate = async (formData) => {
    await updateAuction(id, formData);
    toast.success('Auction settings saved.');
  };

  const handleTogglePurses = async () => {
    try {
      const updated = await toggleOtherTeamPurses(id);
      toast.success(
        updated.settings.showOtherTeamPurses
          ? 'Other teams’ purses are now visible to owners.'
          : 'Other teams’ purses are now hidden from owners.'
      );
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleTogglePublic = async () => {
    try {
      const updated = await togglePublicListing(id);
      toast.success(
        updated.settings.isPublic
          ? 'Auction is now listed on the Public Live directory.'
          : 'Auction unlisted — reachable only via direct link.'
      );
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRegenerateKey = async () => {
    if (!window.confirm('Regenerate the auction-level pass key? The old key will stop working.')) {
      return;
    }
    try {
      const updated = await regenerateAuctionKey(id);
      toast.success(`New auction pass key: ${updated.passKey}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const playerStats = currentStats?.playerStats || {};
  const selfRegUrl = `${window.location.origin}/register-player/${id}`;
  const publicLiveUrl = `${window.location.origin}/auction/${id}/live`;

  const copyPublicLink = () => {
    navigator.clipboard.writeText(publicLiveUrl);
    toast.success('Copied public spectator link!');
  };

  return (
    <AuctionLayout>
      {currentAuction && (
        <div className="space-y-6">
          <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Public Spectator QR Code">
            <div className="flex flex-col items-center text-center">
              <div className="rounded-2xl bg-[#FFFFFF] p-4">
                <QRCodeSVG value={publicLiveUrl} size={200} />
              </div>
              <p className="mt-4 break-all font-mono text-xs text-[#A8A8A8]">{publicLiveUrl}</p>
              <div className="mt-4 flex gap-3">
                <button
                  onClick={copyPublicLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B301] px-4 py-2 text-xs font-bold text-[#0A0A0A]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Link
                </button>
                <a
                  href={publicLiveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#F5B301]" />
                  Open Live View
                </a>
              </div>
            </div>
          </Modal>

          {/* Quick stats + controls */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
              <p className="text-xs uppercase tracking-wider text-[#A8A8A8]">Team Purse</p>
              <p className="mt-1 font-display text-3xl text-[#F5B301]">
                {formatCurrency(currentAuction.purse)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
              <p className="text-xs uppercase tracking-wider text-[#A8A8A8]">Teams Added</p>
              <div className="mt-1 flex items-baseline justify-between">
                <p className="font-display text-3xl text-[#FFFFFF]">
                  {currentStats?.teamCount ?? 0}
                </p>
                <Link
                  to={`/auctions/${id}/teams`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5B301] hover:underline"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Manage
                </Link>
              </div>
            </div>
            <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
              <p className="text-xs uppercase tracking-wider text-[#A8A8A8]">Approved Players</p>
              <div className="mt-1 flex items-baseline justify-between">
                <p className="font-display text-3xl text-[#FFFFFF]">{playerStats.total ?? 0}</p>
                <Link
                  to={`/auctions/${id}/players`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5B301] hover:underline"
                >
                  <Users className="h-3.5 w-3.5" />
                  Manage
                </Link>
              </div>
            </div>
            <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
              <p className="text-xs uppercase tracking-wider text-[#A8A8A8]">Pending Approvals</p>
              <p className="mt-1 font-display text-3xl text-[#F5B301]">
                {playerStats.pending ?? 0}
              </p>
            </div>
          </div>

          {/* Organizer Quick Actions */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
              <div>
                <p className="text-sm font-semibold text-[#FFFFFF]">Owner Purse Visibility</p>
                <p className="text-xs text-[#A8A8A8]">
                  {currentAuction.settings?.showOtherTeamPurses
                    ? 'Owners can see other teams’ remaining purses.'
                    : 'Other teams’ purses are hidden on owner dashboards.'}
                </p>
              </div>
              <button
                onClick={handleTogglePurses}
                className="inline-flex items-center gap-2 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#F5B301] hover:border-[#F5B301]"
              >
                {currentAuction.settings?.showOtherTeamPurses ? (
                  <>
                    <Eye className="h-4 w-4" />
                    Visible (Hide)
                  </>
                ) : (
                  <>
                    <EyeOff className="h-4 w-4" />
                    Hidden (Show)
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
              <div>
                <p className="text-sm font-semibold text-[#FFFFFF]">
                  Make this auction public / listed
                </p>
                <p className="text-xs text-[#A8A8A8]">
                  {currentAuction.settings?.isPublic
                    ? 'Listed on the Public Live directory (/live).'
                    : 'Unlisted — reachable only via direct link.'}
                </p>
              </div>
              <button
                onClick={handleTogglePublic}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                  currentAuction.settings?.isPublic
                    ? 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                    : 'border-[#2B2B2B] bg-[#0A0A0A] text-[#A8A8A8] hover:border-[#F5B301] hover:text-[#FFFFFF]'
                }`}
              >
                {currentAuction.settings?.isPublic ? (
                  <>
                    <Globe className="h-4 w-4" />
                    Public Listed
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    Direct Link Only
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
              <div>
                <p className="text-sm font-semibold text-[#FFFFFF]">
                  Public Spectator Link &amp; QR
                </p>
                <p className="max-w-xs truncate font-mono text-xs text-[#A8A8A8]">
                  {publicLiveUrl}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={copyPublicLink}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
                >
                  <Copy className="h-3.5 w-3.5 text-[#F5B301]" />
                  Copy
                </button>
                <button
                  onClick={() => setQrOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B301] px-3 py-2 text-xs font-bold text-[#0A0A0A] hover:opacity-90"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  QR Code
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B2B2B] bg-[#161616] p-4">
              <div>
                <p className="text-sm font-semibold text-[#FFFFFF]">
                  Auction Key:{' '}
                  <span className="font-mono text-[#F5B301]">{currentAuction.passKey}</span>
                </p>
                <p className="text-xs text-[#A8A8A8]">
                  Shareable player signup:{' '}
                  <a
                    href={selfRegUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#F5B301] hover:underline"
                  >
                    Open form <ExternalLink className="h-3 w-3" />
                  </a>
                </p>
              </div>
              <button
                onClick={handleRegenerateKey}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#F5B301]" />
                Regenerate Key
              </button>
            </div>
          </div>

          <AuctionForm
            key={currentAuction._id + currentAuction.updatedAt}
            initialData={currentAuction}
            submitLabel="Save Auction Changes"
            onSubmit={handleUpdate}
          />
        </div>
      )}
    </AuctionLayout>
  );
}
