import { useState } from 'react';
import { Plus, Trash2, Upload, Check, ArrowRight, ArrowLeft } from 'lucide-react';
import { resolveMediaUrl } from '../api/client';
import { toDateInputValue } from '../utils/format';

const DEFAULT_RULES = [
  { upTo: 10000, increment: 1000 },
  { upTo: 25000, increment: 2500 },
  { upTo: null, increment: 5000 },
];

export default function AuctionForm({
  initialData = null,
  onSubmit,
  submitLabel = 'Create Auction',
  wizardMode = false,
}) {
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [name, setName] = useState(initialData?.name || '');
  const [date, setDate] = useState(
    initialData?.date ? toDateInputValue(initialData.date) : toDateInputValue(new Date(Date.now() + 7 * 86400000))
  );
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(
    initialData?.logo ? resolveMediaUrl(initialData.logo) : ''
  );

  const [purse, setPurse] = useState(initialData?.purse ?? 100000);
  const [minSquad, setMinSquad] = useState(initialData?.minSquad ?? 11);
  const [maxSquad, setMaxSquad] = useState(initialData?.maxSquad ?? 18);
  const [maxOverseas, setMaxOverseas] = useState(
    initialData?.maxOverseas === null || initialData?.maxOverseas === undefined
      ? ''
      : String(initialData.maxOverseas)
  );
  const [minBasePrice, setMinBasePrice] = useState(initialData?.settings?.minBasePrice ?? 1000);

  const [rules, setRules] = useState(
    initialData?.incrementRules?.length
      ? initialData.incrementRules.map((r) => ({
        upTo: r.upTo === null || r.upTo === undefined ? '' : String(r.upTo),
        increment: String(r.increment),
      }))
      : DEFAULT_RULES.map((r) => ({
        upTo: r.upTo === null ? '' : String(r.upTo),
        increment: String(r.increment),
      }))
  );

  const [timerEnabled, setTimerEnabled] = useState(initialData?.settings?.timerEnabled ?? false);
  const [timerSeconds, setTimerSeconds] = useState(initialData?.settings?.timerSeconds ?? 30);
  const [showOtherTeamPurses, setShowOtherTeamPurses] = useState(
    initialData?.settings?.showOtherTeamPurses ?? true
  );
  const [allowSelfRegistration, setAllowSelfRegistration] = useState(
    initialData?.settings?.allowSelfRegistration ?? true
  );
  const [isPublic, setIsPublic] = useState(initialData?.settings?.isPublic ?? false);
  const [autoApproveOwners, setAutoApproveOwners] = useState(
    initialData?.settings?.autoApproveOwners ?? false
  );
  const [allowOwnerJoin, setAllowOwnerJoin] = useState(
    initialData?.settings?.allowOwnerJoin ?? true
  );
  const [allowOwnerTeamLogo, setAllowOwnerTeamLogo] = useState(
    initialData?.settings?.allowOwnerTeamLogo ?? false
  );
  const [allowCoOwnerDevice, setAllowCoOwnerDevice] = useState(
    initialData?.settings?.allowCoOwnerDevice ?? false
  );
  const [showViewerCountPublicly, setShowViewerCountPublicly] = useState(
    initialData?.settings?.showViewerCountPublicly ?? false
  );
  const [allowReactions, setAllowReactions] = useState(
    initialData?.settings?.allowReactions ?? true
  );

  const isLockedPurse = Boolean(initialData && !['draft', 'ready'].includes(initialData.status));

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const addRule = () => {
    setRules((prev) => [...prev, { upTo: '', increment: '5000' }]);
  };

  const updateRule = (idx, field, value) => {
    setRules((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const removeRule = (idx) => {
    if (rules.length <= 1) return;
    setRules((prev) => prev.filter((_, i) => i !== idx));
  };

  const validateStep = (targetStep) => {
    setError('');
    if (targetStep === 1) {
      if (name.trim().length < 2) {
        setError('Auction name must be at least 2 characters.');
        return false;
      }
      if (!date) {
        setError('Please pick a valid auction date.');
        return false;
      }
    }
    if (targetStep === 2) {
      if (Number(purse) < 1000) {
        setError('Team purse must be at least 1,000.');
        return false;
      }
      if (Number(minSquad) < 1 || Number(minSquad) > Number(maxSquad)) {
        setError('Minimum squad size must be at least 1 and cannot exceed maximum squad size.');
        return false;
      }
    }
    if (targetStep === 3) {
      const validRules = rules.every((r) => Number(r.increment) >= 1);
      if (!validRules) {
        setError('Every bid increment rule needs an increment of at least 1.');
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) return;

    const normalizedRules = rules.map((r) => ({
      upTo: r.upTo === '' ? null : Number(r.upTo),
      increment: Number(r.increment),
    }));

    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('date', date);
    if (!isLockedPurse) {
      formData.append('purse', String(Number(purse)));
    }
    formData.append('minSquad', String(Number(minSquad)));
    formData.append('maxSquad', String(Number(maxSquad)));
    formData.append('maxOverseas', maxOverseas === '' ? 'null' : String(Number(maxOverseas)));
    formData.append('incrementRules', JSON.stringify(normalizedRules));
    formData.append(
      'settings',
      JSON.stringify({
        timerEnabled,
        timerSeconds: Number(timerSeconds) || 30,
        showOtherTeamPurses,
        allowSelfRegistration,
        minBasePrice: Number(minBasePrice) || 0,
        isPublic,
        autoApproveOwners,
        allowOwnerJoin,
        allowOwnerTeamLogo,
        allowCoOwnerDevice,
        showViewerCountPublicly,
        allowReactions,
      })
    );
    if (logoFile) {
      formData.append('logo', logoFile);
    }

    setSubmitting(true);
    setError('');
    try {
      await onSubmit(formData);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const showSection = (num) => !wizardMode || step === num;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {wizardMode && (
        <div className="grid grid-cols-3 gap-3">
          {[
            { num: 1, label: '1. Identity' },
            { num: 2, label: '2. Purse & Squad' },
            { num: 3, label: '3. Bids & Rules' },
          ].map((item) => {
            const active = step === item.num;
            const completed = step > item.num;
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => {
                  if (item.num < step || validateStep(step)) setStep(item.num);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition-colors sm:text-sm ${active
                    ? 'border-[#F5B301] bg-[#F5B301]/15 text-[#F5B301]'
                    : completed
                      ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
                      : 'border-[#2B2B2B] bg-[#0A0A0A] text-[#A8A8A8]'
                  }`}
              >
                {completed && <Check className="h-4 w-4" />}
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#EF4444]">
          {error}
        </div>
      )}

      {showSection(1) && (
        <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5 sm:p-6">
          <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">AUCTION IDENTITY</h3>
          <p className="mt-1 text-xs text-[#A8A8A8]">
            Name your league or tournament and optionally upload a crest.
          </p>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Auction Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Campus Premier League 2026"
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Auction Date *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-5">
            <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
              Tournament Logo (optional)
            </label>
            <div className="flex flex-wrap items-center gap-4">
              {logoPreview ? (
                <img
                  src={logoPreview}
                  alt="Auction logo preview"
                  className="h-16 w-16 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-[#2B2B2B] bg-[#0A0A0A] font-display text-xl text-[#A8A8A8]">
                  LOGO
                </div>
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-xs font-semibold text-[#FFFFFF] hover:border-[#F5B301]">
                <Upload className="h-4 w-4 text-[#F5B301]" />
                {logoFile ? logoFile.name : 'Upload Image (PNG/JPG/WEBP)'}
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
            </div>
          </div>
        </div>
      )}

      {showSection(2) && (
        <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5 sm:p-6">
          <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
            PURSE &amp; SQUAD CONSTRAINTS
          </h3>
          <p className="mt-1 text-xs text-[#A8A8A8]">
            Define team budgets and squad size rules enforced during retentions and bidding.
          </p>

          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Purse Per Team *
              </label>
              <input
                type="number"
                min={1000}
                step={500}
                required
                disabled={isLockedPurse}
                value={purse}
                onChange={(e) => setPurse(e.target.value)}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm text-[#F5B301] font-semibold focus:border-[#F5B301] focus:outline-none disabled:opacity-50"
              />
              {isLockedPurse && (
                <p className="mt-1 text-[11px] text-[#A8A8A8]">
                  Purse is locked after auction starts.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Min Squad Size *
              </label>
              <input
                type="number"
                min={1}
                max={30}
                required
                value={minSquad}
                onChange={(e) => setMinSquad(e.target.value)}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Max Squad Size *
              </label>
              <input
                type="number"
                min={1}
                max={40}
                required
                value={maxSquad}
                onChange={(e) => setMaxSquad(e.target.value)}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Max Overseas / Guest (optional)
              </label>
              <input
                type="number"
                min={0}
                max={25}
                value={maxOverseas}
                onChange={(e) => setMaxOverseas(e.target.value)}
                placeholder="No limit"
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                Min Base Price (Reserve Math)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                value={minBasePrice}
                onChange={(e) => setMinBasePrice(e.target.value)}
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-4 py-2.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#A8A8A8]">
                Reserved per unfilled slot to guarantee min squad completion.
              </p>
            </div>
          </div>
        </div>
      )}

      {showSection(3) && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
                  BID INCREMENT RULES
                </h3>
                <p className="mt-1 text-xs text-[#A8A8A8]">
                  Set tiered increments. Leave &quot;Up To&quot; empty for the catch-all top slab.
                </p>
              </div>
              <button
                type="button"
                onClick={addRule}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-[#F5B301] hover:border-[#F5B301]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Tier
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {rules.map((rule, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 items-center gap-3 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3 sm:grid-cols-[1fr_1fr_auto]"
                >
                  <div>
                    <label className="mb-1 block text-[11px] uppercase tracking-wider text-[#A8A8A8]">
                      Up To Bid Price (empty = above all)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={rule.upTo}
                      onChange={(e) => updateRule(idx, 'upTo', e.target.value)}
                      placeholder="Above previous tiers"
                      className="w-full rounded-lg border border-[#2B2B2B] bg-[#161616] px-3 py-2 text-sm text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] uppercase tracking-wider text-[#A8A8A8]">
                      Increment By (+)
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={rule.increment}
                      onChange={(e) => updateRule(idx, 'increment', e.target.value)}
                      className="w-full rounded-lg border border-[#2B2B2B] bg-[#161616] px-3 py-2 text-sm font-semibold text-[#F5B301] focus:border-[#F5B301] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRule(idx)}
                    disabled={rules.length <= 1}
                    className="mt-4 inline-flex items-center justify-center rounded-lg border border-[#2B2B2B] bg-[#161616] p-2.5 text-[#A8A8A8] hover:border-[#EF4444] hover:text-[#EF4444] disabled:opacity-30 sm:mt-5"
                    title="Remove rule"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#2B2B2B] bg-[#161616] p-5 sm:p-6">
            <h3 className="font-display text-2xl tracking-wide text-[#FFFFFF]">
              DASHBOARD &amp; TIMER SETTINGS
            </h3>

            <div className="mt-4 space-y-4">
              <label className="flex items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#FFFFFF]">
                    Show Other Teams&apos; Purses on Owner Dashboards
                  </p>
                  <p className="text-xs text-[#A8A8A8]">
                    You can also toggle this live anytime during the auction.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={showOtherTeamPurses}
                  onChange={(e) => setShowOtherTeamPurses(e.target.checked)}
                  className="h-5 w-5 accent-[#F5B301]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#FFFFFF]">
                    Allow Public Player Self-Registration
                  </p>
                  <p className="text-xs text-[#A8A8A8]">
                    Let players submit their own profile via a shareable link for your approval.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={allowSelfRegistration}
                  onChange={(e) => setAllowSelfRegistration(e.target.checked)}
                  className="h-5 w-5 accent-[#F5B301]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#FFFFFF]">
                    Make this auction public / listed
                  </p>
                  <p className="text-xs text-[#A8A8A8]">
                    When off, the auction is reachable only by direct spectator link.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="h-5 w-5 accent-[#F5B301]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#FFFFFF]">
                    Open for Team Owner Joining
                  </p>
                  <p className="text-xs text-[#A8A8A8]">
                    Allow owners to enter pass keys and request entry to teams.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={allowOwnerJoin}
                  onChange={(e) => setAllowOwnerJoin(e.target.checked)}
                  className="h-5 w-5 accent-[#F5B301]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#FFFFFF]">
                    Auto-approve owner joins
                  </p>
                  <p className="text-xs text-[#A8A8A8]">
                    For trusted groups — skip manual approval after pass-key + captain details.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={autoApproveOwners}
                  onChange={(e) => setAutoApproveOwners(e.target.checked)}
                  className="h-5 w-5 accent-[#F5B301]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#FFFFFF]">
                    Allow owners to upload team logo on join
                  </p>
                  <p className="text-xs text-[#A8A8A8]">
                    Lets approved team owners set or update their team logo when joining.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={allowOwnerTeamLogo}
                  onChange={(e) => setAllowOwnerTeamLogo(e.target.checked)}
                  className="h-5 w-5 accent-[#F5B301]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#FFFFFF]">
                    Allow co-owner device per team
                  </p>
                  <p className="text-xs text-[#A8A8A8]">
                    Off by default (approving a second device replaces the first session).
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={allowCoOwnerDevice}
                  onChange={(e) => setAllowCoOwnerDevice(e.target.checked)}
                  className="h-5 w-5 accent-[#F5B301]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#FFFFFF]">
                    Show live viewer count publicly
                  </p>
                  <p className="text-xs text-[#A8A8A8]">
                    Off by default (viewer count is visible to the organizer only).
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={showViewerCountPublicly}
                  onChange={(e) => setShowViewerCountPublicly(e.target.checked)}
                  className="h-5 w-5 accent-[#F5B301]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#FFFFFF]">
                    Enable spectator emoji reactions
                  </p>
                  <p className="text-xs text-[#A8A8A8]">
                    Spectators can send floating clap/fire reactions on the Live &amp; Big Screen view.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={allowReactions}
                  onChange={(e) => setAllowReactions(e.target.checked)}
                  className="h-5 w-5 accent-[#F5B301]"
                />
              </label>

              <div className="rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-4">
                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-[#FFFFFF]">Enable Countdown Timer</p>
                    <p className="text-xs text-[#A8A8A8]">
                      Optional visual countdown per player on the auction block.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={timerEnabled}
                    onChange={(e) => setTimerEnabled(e.target.checked)}
                    className="h-5 w-5 accent-[#F5B301]"
                  />
                </label>

                {timerEnabled && (
                  <div className="mt-4 flex items-center gap-3 border-t border-[#2B2B2B] pt-3">
                    <label className="text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
                      Seconds per bid:
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={timerSeconds}
                      onChange={(e) => setTimerSeconds(e.target.value)}
                      className="w-24 rounded-lg border border-[#2B2B2B] bg-[#161616] px-3 py-1.5 text-sm text-[#FFFFFF] focus:border-[#F5B301] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        {wizardMode && step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#2B2B2B] bg-[#161616] px-5 py-3 text-sm font-semibold text-[#FFFFFF] hover:border-[#F5B301]"
          >
            <ArrowLeft className="h-4 w-4" />
            Previous
          </button>
        ) : (
          <div />
        )}

        {wizardMode && step < 3 ? (
          <button
            type="button"
            onClick={() => {
              if (validateStep(step)) setStep((s) => s + 1);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F5B301] px-6 py-3 text-sm font-bold text-[#0A0A0A] hover:opacity-90"
          >
            Next Step
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F5B301] px-6 py-3 text-sm font-bold text-[#0A0A0A] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : submitLabel}
          </button>
        )}
      </div>
    </form>
  );
}
