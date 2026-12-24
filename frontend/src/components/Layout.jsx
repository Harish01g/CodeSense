import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import {
  Code2,
  FolderGit2,
  History,
  UserRound,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "./ThemeToggle";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/review", label: "Code Editor", icon: Code2 },
  { to: "/history", label: "Review History", icon: History },
  { to: "/repositories", label: "Repositories", icon: FolderGit2 },
  { to: "/settings/github", label: "GitHub OAuth", icon: GitBranch },
  { to: "/profile", label: "Profile & settings", icon: UserRound },
];

export default function Layout() {
  const { user, logout, githubConnection } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="mobile-topbar">
        <Link to="/" className="brand-logo" onClick={closeMenu}>
          <span className="brand-mark" aria-hidden="true">
            <ShieldCheck size={18} />
          </span>
          <span>CodeSense</span>
        </Link>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-controls="primary-sidebar"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        >
          {menuOpen ? <X size={16} /> : <Menu size={16} />}
          Menu
        </button>
      </header>

      {menuOpen && (
        <div
          className="sidebar-backdrop"
          onClick={closeMenu}
          aria-hidden="true"
        />
      )}

      <aside
        id="primary-sidebar"
        className={`sidebar ${menuOpen ? "open" : ""}`}
        aria-label="Primary navigation"
      >
        <div>
          <div className="brand-row">
            <Link to="/" className="brand-logo" onClick={closeMenu}>
              <span className="brand-mark" aria-hidden="true">
                <ShieldCheck size={18} />
              </span>
              <span>CodeSense</span>
            </Link>
            <span className="badge badge-neutral">AI Review</span>
          </div>

          <nav className="nav-list" aria-label="Workspace sections">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={closeMenu}
                className={({ isActive }) =>
                  `nav-link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <ThemeToggle />
          <Link
            to="/settings/github"
            className="github-pill"
            onClick={closeMenu}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
              <span
                className={`status-dot ${
                  githubConnection.connected ? "connected" : "disconnected"
                }`}
                aria-hidden="true"
              />
              <span>
                {githubConnection.connected
                  ? `@${githubConnection.account?.username || "connected"}`
                  : "GitHub disconnected"}
              </span>
            </span>
            <span style={{ color: "var(--accent-primary)", fontWeight: 600 }}>
              {githubConnection.connected ? "Manage" : "Connect"}
            </span>
          </Link>

          <div className="user-card">
            <Link to="/profile" className="user-email" title={user?.email} onClick={closeMenu}>
              {user?.displayName || user?.email}
            </Link>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => logout()}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={15} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      <main id="main-content" className="main-content">
        <Outlet />
      </main>
    </div>
  );
}
