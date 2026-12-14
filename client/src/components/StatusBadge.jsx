const STATUS_STYLES = {
  draft: 'border-[#2B2B2B] bg-[#2B2B2B]/60 text-[#A8A8A8]',
  live: 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]',
  paused: 'border-[#F5B301]/40 bg-[#F5B301]/15 text-[#F5B301]',
  completed: 'border-[#FFFFFF]/20 bg-[#FFFFFF]/10 text-[#FFFFFF]',
  available: 'border-[#F5B301]/40 bg-[#F5B301]/10 text-[#F5B301]',
  sold: 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]',
  unsold: 'border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]',
  retained: 'border-[#FFFFFF]/30 bg-[#FFFFFF]/15 text-[#FFFFFF]',
  pending: 'border-[#F5B301]/50 bg-[#F5B301]/20 text-[#F5B301]',
};

export default function StatusBadge({ status }) {
  const key = String(status || '').toLowerCase();
  const style = STATUS_STYLES[key] || STATUS_STYLES.draft;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${style}`}
    >
      {key === 'live' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22C55E]" />}
      {status}
    </span>
  );
}
