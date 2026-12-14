export default function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#2B2B2B] border-t-[#F5B301]" />
      <p className="text-sm text-[#A8A8A8]">{label}</p>
    </div>
  );
}
