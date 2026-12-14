import { AnimatePresence, motion } from 'framer-motion';
import { formatCurrency } from '../utils/format';
import { resolveMediaUrl } from '../api/client';

export default function SoldUnsoldOverlay({ announcement, onDismiss }) {
  return (
    <AnimatePresence>
      {announcement && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onDismiss}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/85 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.75, opacity: 0, rotate: -4 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 0.85, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className={`relative w-full max-w-lg overflow-hidden rounded-3xl border-2 bg-[#161616] p-8 text-center shadow-2xl ${
              announcement.type === 'sold' ? 'border-[#22C55E]' : 'border-[#EF4444]'
            }`}
          >
            {announcement.player?.photo ? (
              <img
                src={resolveMediaUrl(announcement.player.photo)}
                alt={announcement.player.name}
                className="mx-auto h-28 w-28 rounded-2xl border border-[#2B2B2B] object-cover"
              />
            ) : (
              <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-2xl border border-[#2B2B2B] bg-[#0A0A0A] font-display text-4xl text-[#F5B301]">
                {announcement.player?.name?.slice(0, 2).toUpperCase()}
              </div>
            )}

            <h2 className="mt-4 font-display text-4xl tracking-wider text-[#FFFFFF]">
              {announcement.player?.name}
            </h2>
            <p className="text-xs uppercase tracking-[0.2em] text-[#A8A8A8]">
              {announcement.player?.role} · {announcement.player?.category}
            </p>

            <motion.div
              initial={{ scale: 2.2, opacity: 0, rotate: -14 }}
              animate={{ scale: 1, opacity: 1, rotate: -6 }}
              transition={{ delay: 0.12, type: 'spring', stiffness: 300, damping: 16 }}
              className={`mx-auto mt-6 inline-block rounded-2xl border-4 px-8 py-2 font-display text-6xl tracking-widest ${
                announcement.type === 'sold'
                  ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]'
                  : 'border-[#EF4444] bg-[#EF4444]/15 text-[#EF4444]'
              }`}
            >
              {announcement.type === 'sold' ? 'SOLD!' : 'UNSOLD'}
            </motion.div>

            {announcement.type === 'sold' && announcement.team && (
              <div className="mt-6 rounded-2xl border border-[#2B2B2B] bg-[#0A0A0A] p-4">
                <p className="text-xs uppercase tracking-wider text-[#A8A8A8]">Sold To</p>
                <p className="mt-1 text-xl font-bold text-[#FFFFFF]">
                  {announcement.team.name}
                  {announcement.team.captainName ? (
                    <span className="text-sm font-medium text-[#A8A8A8]">
                      {' '}
                      (Captain: {announcement.team.captainName})
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 font-display text-4xl text-[#F5B301] gold-glow">
                  {formatCurrency(announcement.price)}
                </p>
              </div>
            )}

            <p className="mt-5 text-xs text-[#A8A8A8]">Click anywhere to dismiss</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
