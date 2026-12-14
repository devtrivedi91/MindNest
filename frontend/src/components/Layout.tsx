import { useState, type FormEvent } from 'react';
import {
  Bookmark,
  BookOpen,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/subjects', label: 'Subjects & Topics', icon: FolderTree },
  { to: '/conversations', label: 'Conversations', icon: MessageSquare },
  { to: '/notes', label: 'Notes', icon: FileText },
  { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Layout() {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const navigate = useNavigate();

  const handleQuickSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="row-between">
          <div className="brand">
            <span className="brand-badge" aria-hidden="true">
              <BookOpen size={17} />
            </span>
            <span>AI Companion</span>
          </div>
          <button
            type="button"
            className="btn btn-sm mobile-menu-btn"
            aria-label="Close navigation menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-pill" title={user?.email}>
            {user?.displayName || user?.email}
          </div>
          <button type="button" className="btn btn-sm" onClick={logout}>
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="btn btn-sm mobile-menu-btn"
            aria-label="Open navigation menu"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={18} />
          </button>

          <search style={{ flex: '1 1 320px', maxWidth: 460 }}>
            <form onSubmit={handleQuickSearch} className="row" style={{ gap: '0.5rem' }}>
              <label htmlFor="topbar-search" className="visually-hidden">
                Search notes, subjects, and conversations
              </label>
              <input
                id="topbar-search"
                name="q"
                type="search"
                className="input"
                style={{ minHeight: 38 }}
                placeholder="Search notes, topics, code..."
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                spellCheck={false}
              />
              <button type="submit" className="btn btn-sm" style={{ minHeight: 38 }}>
                Search
              </button>
            </form>
          </search>

          <div className="row">
            <NavLink to="/conversations" className="btn btn-sm btn-primary">
              Import / Capture
            </NavLink>
          </div>
        </header>

        <main className="page-container">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
