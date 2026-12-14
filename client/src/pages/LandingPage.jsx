import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Tv, KeyRound } from 'lucide-react';
import { useAuthStore } from '../store/authStore';

export default function LandingPage() {
  const { user } = useAuthStore();

  return (
    <div className="relative flex min-h-[calc(100vh-65px)] items-center justify-center overflow-hidden px-4 py-12 sm:px-6">
      {/* Subtle yellow radial ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-[380px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F5B301]/12 blur-[130px]"
      />

      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative w-full max-w-xl rounded-3xl border border-[#E2E2E2] bg-[#FFFFFF] p-8 text-center shadow-xl sm:p-12 dark:border-[#2B2B2B] dark:bg-[#161616]"
      >
        <div className="mx-auto w-28 overflow-hidden rounded-2xl border-2 border-[#F5B301]/60 bg-[#0A0A0A] shadow-lg sm:w-32">
          <img
            src="/soldout-logo.jpg"
            alt="SOLDOUT – Cricket Auction Desk"
            className="h-28 w-28 object-cover sm:h-32 sm:w-32"
          />
        </div>

        <p className="mt-6 text-xs font-bold uppercase tracking-[0.26em] text-[#855800] dark:text-[#F5B301]">
          SOLDOUT – Cricket Auction Desk
        </p>

        <h1 className="mt-2 font-display text-5xl leading-[0.96] tracking-wider text-[#0A0A0A] sm:text-6xl dark:text-[#FFFFFF]">
          BUILD YOUR TEAM.
          <br />
          <span className="text-[#855800] dark:text-[#F5B301]">WIN THE GAME.</span>
        </h1>

        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-[#5F5F5F] sm:text-base dark:text-[#A8A8A8]">
          Host real-time cricket player auctions, manage squads and purses, and broadcast live
          bidding to every team and spectator.
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {user ? (
            <Link
              to="/dashboard"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F5B301] px-7 py-3.5 text-sm font-bold text-[#0A0A0A] shadow-md transition-transform hover:scale-[1.02] sm:w-auto"
            >
              Open Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F5B301] px-7 py-3.5 text-sm font-bold text-[#0A0A0A] shadow-md transition-transform hover:scale-[1.02] sm:w-auto"
              >
                Sign In
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex w-full items-center justify-center rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] px-7 py-3.5 text-sm font-semibold text-[#0A0A0A] transition-colors hover:border-[#F5B301] dark:border-[#2B2B2B] dark:bg-[#0A0A0A] dark:text-[#FFFFFF]"
              >
                Create Account
              </Link>
            </>
          )}
        </div>

        <div className="mt-7 flex flex-col items-center justify-center gap-3 border-t border-[#E2E2E2] pt-5 sm:flex-row sm:gap-6 dark:border-[#2B2B2B]">
          <Link
            to="/join"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5B301]/50 bg-[#F5B301]/10 px-4 py-2 text-xs font-bold text-[#855800] transition-colors hover:bg-[#F5B301] hover:text-[#0A0A0A] dark:text-[#F5B301]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Join as Team Owner
          </Link>
          <Link
            to="/live"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5F5F5F] transition-colors hover:text-[#0A0A0A] dark:text-[#A8A8A8] dark:hover:text-[#F5B301]"
          >
            <Tv className="h-3.5 w-3.5 text-[#855800] dark:text-[#F5B301]" />
            Explore Public Live Auctions
          </Link>
        </div>
      </motion.section>
    </div>
  );
}
