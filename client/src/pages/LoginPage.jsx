import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LogIn, Mail, Lock } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';

export default function LoginPage() {
  const { login, loading } = useAuthStore();
  const toast = useToastStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const from = redirectParam || location.state?.from || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await login({ email, password });
      toast.success('Welcome back to the auction desk!');
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-80px)] max-w-md items-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full rounded-2xl border border-[#2B2B2B] bg-[#161616] p-6 shadow-2xl sm:p-8"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5B301] text-[#0A0A0A]">
            <LogIn className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-3xl tracking-wide text-[#FFFFFF]">ORGANIZER LOGIN</h1>
            <p className="text-xs text-[#A8A8A8]">Sign in to manage your cricket auctions</p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#EF4444]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A8A8A8]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="organizer@soldout.app"
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] py-2.5 pr-4 pl-10 text-sm text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A8A8A8]">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A8A8A8]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] py-2.5 pr-4 pl-10 text-sm text-[#FFFFFF] placeholder-[#A8A8A8]/50 focus:border-[#F5B301] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#F5B301] py-3 text-sm font-bold text-[#0A0A0A] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign In to Dashboard'}
          </button>
        </form>

        <div className="mt-5 rounded-xl border border-[#2B2B2B] bg-[#0A0A0A] p-3.5 text-xs text-[#A8A8A8]">
          <p className="font-semibold text-[#F5B301]">Demo Seed Credentials</p>
          <p className="mt-1">
            Email: <span className="text-[#FFFFFF]">organizer@soldout.app</span> · Password:{' '}
            <span className="text-[#FFFFFF]">Password123!</span>
          </p>
        </div>

        <p className="mt-6 text-center text-sm text-[#A8A8A8]">
          New organizer?{' '}
          <Link
            to={redirectParam ? `/register?redirect=${encodeURIComponent(redirectParam)}` : '/register'}
            className="font-semibold text-[#F5B301] hover:underline"
          >
            Create an account
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
