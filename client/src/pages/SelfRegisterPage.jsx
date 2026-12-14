import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, Upload, UserPlus } from 'lucide-react';
import { api, resolveMediaUrl } from '../api/client';
import {
  formatCurrency,
  formatDate,
  PLAYER_ROLES,
  BATTING_STYLES,
  BOWLING_STYLES,
} from '../utils/format';
import LoadingSpinner from '../components/LoadingSpinner';

export default function SelfRegisterPage() {
  const { auctionId } = useParams();
  const [auction, setAuction] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [name, setName] = useState('');
  const [role, setRole] = useState('Batsman');
  const [battingStyle, setBattingStyle] = useState('Right-hand bat');
  const [bowlingStyle, setBowlingStyle] = useState('None');
  const [age, setAge] = useState(22);
  const [basePrice, setBasePrice] = useState(1000);
  const [isOverseas, setIsOverseas] = useState(false);
  const [statsNote, setStatsNote] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedPlayer, setSubmittedPlayer] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .get(`/auctions/public/${auctionId}`)
      .then((res) => {
        if (!active) return;
        const auc = res.data.data.auction;
        setAuction(auc);
        setBasePrice(auc.settings?.minBasePrice || 1000);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err.message);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [auctionId]);

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('role', role);
    formData.append('battingStyle', battingStyle);
    formData.append('bowlingStyle', bowlingStyle);
    formData.append('age', String(Number(age) || 22));
    formData.append('basePrice', String(Number(basePrice) || 0));
    formData.append('isOverseas', String(Boolean(isOverseas)));
    formData.append('statsNote', statsNote.trim());
    if (photoFile) formData.append('photo', photoFile);

    setSubmitting(true);
    try {
      const res = await api.post(`/players/public/${auctionId}/self-register`, formData);
      setSubmittedPlayer(res.data.data.player);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <LoadingSpinner label="Loading player registration form..." />
      </div>
    );
  }

  if (loadError || !auction) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-2xl border border-[#EF4444]/40 bg-[#161616] p-8 text-center">
          <h1 className="font-display text-3xl text-[#FFFFFF]">REGISTRATION UNAVAILABLE</h1>
          <p className="mt-2 text-sm text-[#A8A8A8]">{loadError || 'Auction not found.'}</p>
          <Link
            to="/"
            className="mt-6 inline-block rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-bold text-[#0A0A0A]"
          >
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  if (submittedPlayer) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-2xl border border-[#22C55E]/45 bg-[#161616] p-8 text-center"
        >
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#22C55E]" />
          <h1 className="mt-4 font-display text-4xl text-[#FFFFFF]">REGISTRATION SUBMITTED</h1>
          <p className="mt-2 text-sm text-[#A8A8A8]">
            Thanks <strong className="text-[#FFFFFF]">{submittedPlayer.name}</strong>! Your profile
            for <strong className="text-[#F5B301]">{auction.name}</strong> is awaiting organizer
            approval.
          </p>
          <button
            onClick={() => {
              setSubmittedPlayer(null);
              setName('');
              setStatsNote('');
              setPhotoFile(null);
              setPhotoPreview('');
            }}
            className="mt-6 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
          >
            Register Another Player
          </button>
        </motion.div>
      </div>
    );
  }

  const closed = !auction.settings?.allowSelfRegistration || auction.status === 'completed';

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-6 sm:p-8">
        <div className="flex items-center gap-4 border-b border-[#2B2B2B] pb-5">
          {auction.logo ? (
            <img
              src={resolveMediaUrl(auction.logo)}
              alt={auction.name}
              className="h-14 w-14 rounded-xl border border-[#2B2B2B] object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#F5B301] text-[#0A0A0A]">
              <UserPlus className="h-6 w-6" />
            </div>
          )}
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F5B301]">
              Player Self-Registration
            </p>
            <h1 className="font-display text-3xl tracking-wide text-[#FFFFFF]">{auction.name}</h1>
            <p className="text-xs text-[#A8A8A8]">
              Auction Date: {formatDate(auction.date)} · Min Base Price:{' '}
              {formatCurrency(auction.settings?.minBasePrice || 0)}
            </p>
          </div>
        </div>

        {closed ? (
          <div className="mt-6 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-5 text-center text-sm text-[#EF4444]">
            Self-registration is currently closed for this auction.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {submitError && (
              <div className="rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#EF4444]">
                {submitError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                  Primary Role *
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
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
                  value={battingStyle}
                  onChange={(e) => setBattingStyle(e.target.value)}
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
                  value={bowlingStyle}
                  onChange={(e) => setBowlingStyle(e.target.value)}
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
                  Age *
                </label>
                <input
                  type="number"
                  min={10}
                  max={70}
                  required
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                  Preferred Base Price *
                </label>
                <input
                  type="number"
                  min={auction.settings?.minBasePrice || 0}
                  step={500}
                  required
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm font-semibold text-[#F5B301] focus:border-[#F5B301] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Highlights / Stats Note (optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={statsNote}
                onChange={(e) => setStatsNote(e.target.value)}
                placeholder="e.g. Top wicket-taker in Inter-Department Cup 2025"
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3.5">
              <div className="flex items-center gap-3">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Preview"
                    className="h-12 w-12 rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-[#2B2B2B] text-[10px] text-[#A8A8A8]">
                    PHOTO
                  </div>
                )}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#2B2B2B] bg-[#161616] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]">
                  <Upload className="h-3.5 w-3.5 text-[#F5B301]" />
                  {photoFile ? photoFile.name : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    className="hidden"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#FFFFFF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isOverseas}
                  onChange={(e) => setIsOverseas(e.target.checked)}
                  className="h-4 w-4 accent-[#F5B301]"
                />
                Guest / Overseas Player
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#F5B301] py-3 text-sm font-bold text-[#0A0A0A] hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Player Registration'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
