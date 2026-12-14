import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X, LayoutDashboard, PlusCircle } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import ThemeToggle from './ThemeToggle';

export default function Navbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isLandingLoggedOut = !user && location.pathname === '/';

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#F5B301] text-[#0A0A0A] font-semibold'
        : 'text-[#5F5F5F] hover:text-[#0A0A0A] hover:bg-[#F5F5F5] dark:text-[#A8A8A8] dark:hover:text-[#FFFFFF] dark:hover:bg-[#161616]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E2E2] bg-[#FFFFFF]/90 backdrop-blur-md transition-colors dark:border-[#2B2B2B] dark:bg-[#0A0A0A]/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="group flex items-center gap-2.5">
          <img
            src="/soldout-logo.jpg"
            alt="SOLDOUT logo"
            className="h-10 w-10 rounded-xl border border-[#F5B301]/50 bg-[#0A0A0A] object-cover shadow-sm transition-transform group-hover:scale-105"
          />
          <div>
            <span className="font-display text-2xl leading-none tracking-wider text-[#0A0A0A] dark:text-[#FFFFFF]">
              SOLD<span className="text-[#855800] dark:text-[#F5B301]">OUT</span>
            </span>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#5F5F5F] dark:text-[#A8A8A8]">
              Cricket Auction Desk
            </p>
          </div>
        </Link>

        {/* Minimal header on logged-out Landing Page: Logo + ThemeToggle + Sign In */}
        {isLandingLoggedOut ? (
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              to="/login"
              className="rounded-xl bg-[#F5B301] px-4 py-2 text-sm font-bold text-[#0A0A0A] transition-opacity hover:opacity-90"
            >
              Sign In
            </Link>
          </div>
        ) : (
          <>
            <nav className="hidden items-center gap-2 md:flex">
              {user ? (
                <>
                  <NavLink to="/live" className={navLinkClass}>
                    Public Live
                  </NavLink>
                  <NavLink to="/dashboard" className={navLinkClass}>
                    <span className="inline-flex items-center gap-1.5">
                      <LayoutDashboard className="h-4 w-4" />
                      My Auctions
                    </span>
                  </NavLink>
                  <Link
                    to="/auctions/new"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5B301] px-3.5 py-2 text-sm font-semibold text-[#0A0A0A] transition-opacity hover:opacity-90"
                  >
                    <PlusCircle className="h-4 w-4" />
                    New Auction
                  </Link>
                  <ThemeToggle />
                  <div className="ml-1 flex items-center gap-3 border-l border-[#E2E2E2] pl-3 dark:border-[#2B2B2B]">
                    <div className="text-right">
                      <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-[#5F5F5F] dark:text-[#A8A8A8]">{user.email}</p>
                    </div>
                    <button
                      onClick={handleLogout}
                      title="Log out"
                      className="rounded-lg border border-[#E2E2E2] bg-[#F5F5F5] p-2 text-[#5F5F5F] transition-colors hover:border-[#EF4444] hover:text-[#EF4444] dark:border-[#2B2B2B] dark:bg-[#161616] dark:text-[#A8A8A8]"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <NavLink to="/live" className={navLinkClass}>
                    Public Live Auctions
                  </NavLink>
                  <NavLink to="/join" className={navLinkClass}>
                    Join Auction
                  </NavLink>
                  <NavLink to="/login" className={navLinkClass}>
                    Sign In
                  </NavLink>
                  <Link
                    to="/register"
                    className="rounded-lg bg-[#F5B301] px-4 py-2 text-sm font-semibold text-[#0A0A0A] transition-opacity hover:opacity-90"
                  >
                    Sign Up
                  </Link>
                  <ThemeToggle />
                </>
              )}
            </nav>

            <div className="flex items-center gap-2 md:hidden">
              <ThemeToggle />
              <button
                onClick={() => setMobileOpen((prev) => !prev)}
                className="rounded-lg border border-[#E2E2E2] bg-[#F5F5F5] p-2 text-[#0A0A0A] dark:border-[#2B2B2B] dark:bg-[#161616] dark:text-[#FFFFFF]"
                aria-label="Toggle menu"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </>
        )}
      </div>

      {!isLandingLoggedOut && mobileOpen && (
        <div className="border-t border-[#E2E2E2] bg-[#FFFFFF] px-4 py-4 md:hidden dark:border-[#2B2B2B] dark:bg-[#161616]">
          <div className="flex flex-col gap-2">
            <NavLink to="/live" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              Public Live Auctions
            </NavLink>
            {!user && (
              <NavLink to="/join" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                Join Auction
              </NavLink>
            )}
            {user ? (
              <>
                <NavLink
                  to="/dashboard"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  My Auctions
                </NavLink>
                <Link
                  to="/auctions/new"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg bg-[#F5B301] px-4 py-2.5 text-center text-sm font-semibold text-[#0A0A0A]"
                >
                  + Create New Auction
                </Link>
                <div className="mt-2 flex items-center justify-between border-t border-[#E2E2E2] pt-3 dark:border-[#2B2B2B]">
                  <div>
                    <p className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      {user.name}
                    </p>
                    <p className="text-xs text-[#5F5F5F] dark:text-[#A8A8A8]">{user.email}</p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#EF4444]/40 px-3 py-1.5 text-xs font-medium text-[#EF4444]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Logout
                  </button>
                </div>
              </>
            ) : (
              <>
                <NavLink to="/login" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  Sign In
                </NavLink>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg bg-[#F5B301] px-4 py-2.5 text-center text-sm font-semibold text-[#0A0A0A]"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
