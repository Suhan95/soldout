import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useToastStore } from '../store/toastStore';

export default function ToastContainer() {
  const { toasts, dismiss } = useToastStore();

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2">
      <AnimatePresence>
        {toasts.map((toast) => {
          const isError = toast.type === 'error';
          const isSuccess = toast.type === 'success';
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-[#161616] p-3.5 shadow-2xl ${
                isError
                  ? 'border-[#EF4444]/60'
                  : isSuccess
                  ? 'border-[#22C55E]/60'
                  : 'border-[#F5B301]/60'
              }`}
            >
              {isError ? (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
              ) : isSuccess ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#22C55E]" />
              ) : (
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#F5B301]" />
              )}
              <div className="min-w-0 flex-1">
                {toast.title && (
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#FFFFFF]">
                    {toast.title}
                  </p>
                )}
                <p className="mt-0.5 text-sm text-[#A8A8A8]">{toast.message}</p>
              </div>
              <button
                onClick={() => dismiss(toast.id)}
                className="rounded p-1 text-[#A8A8A8] hover:bg-[#2B2B2B] hover:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
