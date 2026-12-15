import { useCallback, useEffect, useState } from 'react';
import { Laptop, LogOut, Puzzle, RefreshCw, ShieldCheck } from 'lucide-react';
import type { SessionDTO } from '@alc/shared';
import { api } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';

function sessionDeviceLabel(session: SessionDTO): string {
  const agent = session.userAgent ?? '';
  const browser = agent.includes('Edg/')
    ? 'Edge'
    : agent.includes('Firefox/')
      ? 'Firefox'
      : agent.includes('Chrome/')
        ? 'Chrome'
        : agent.includes('Safari/')
          ? 'Safari'
          : 'Browser';
  const platform = agent.includes('Windows')
    ? 'Windows'
    : agent.includes('Mac OS')
      ? 'macOS'
      : agent.includes('Android')
        ? 'Android'
        : agent.includes('iPhone') || agent.includes('iPad')
          ? 'iOS'
          : agent.includes('Linux')
            ? 'Linux'
            : 'unknown device';

  return session.clientType === 'extension'
    ? `Chrome extension · ${browser} on ${platform}`
    : `${browser} on ${platform}`;
}

export function SettingsPage() {
  const { user, logout } = useAuth();
  const [extBundle, setExtBundle] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionDTO[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [sessionToRevoke, setSessionToRevoke] = useState<SessionDTO | null>(null);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);
  const [revokingSession, setRevokingSession] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);

  const loadSessions = useCallback(async () => {
    setSessionError(null);
    setLoadingSessions(true);
    try {
      const result = await api.listSessions();
      setSessions(result.sessions);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Failed to load sessions.');
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleGenerateToken = async () => {
    setError(null);
    setCopied(false);
    try {
      const session = await api.issueExtensionToken();
      const payload = JSON.stringify({
        apiBaseUrl: window.location.origin.includes('5173')
          ? 'http://localhost:5000/api'
          : `${window.location.origin}/api`,
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        userEmail: session.user.email,
      });
      setExtBundle(payload);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to generate extension connection.',
      );
    }
  };

  const handleCopy = async () => {
    if (!extBundle) return;
    await navigator.clipboard.writeText(extBundle);
    setCopied(true);
  };

  const handleRevokeSession = async () => {
    if (!sessionToRevoke) return;
    const targetSession = sessionToRevoke;
    setSessionToRevoke(null);
    setSessionError(null);
    setRevokingSession(true);
    try {
      await api.revokeSession(targetSession.id);
      if (targetSession.isCurrent) {
        await logout();
        return;
      }
      await loadSessions();
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Failed to revoke session.');
    } finally {
      setRevokingSession(false);
    }
  };

  const handleRevokeAllSessions = async () => {
    setConfirmRevokeAll(false);
    setSessionError(null);
    setRevokingAll(true);
    try {
      await api.revokeAllSessions();
      setSessions([]);
      await logout();
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Failed to revoke sessions.');
    } finally {
      setRevokingAll(false);
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Account details and Chrome Extension connection.
          </p>
        </div>
      </div>

      <section className="card stack">
        <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Account</h2>
        <div>
          <div>
            <strong>Email:</strong> {user?.email}
          </div>
          <div>
            <strong>Display Name:</strong> {user?.displayName || '—'}
          </div>
          <div>
            <strong>Member since:</strong>{' '}
            {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
          </div>
        </div>
      </section>

      <section className="card stack">
        <div className="row-between">
          <div>
            <div className="row" style={{ gap: '0.55rem' }}>
              <ShieldCheck size={19} aria-hidden="true" />
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Active Sessions</h2>
            </div>
            <p className="field-hint" style={{ margin: '0.35rem 0 0' }}>
              Review signed-in browsers and extension connections. Revoking a session blocks its next API request.
            </p>
          </div>
          <div className="row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void loadSessions()}
              disabled={loadingSessions || revokingAll}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => setConfirmRevokeAll(true)}
              disabled={sessions.length === 0 || revokingAll}
            >
              <LogOut size={14} aria-hidden="true" />
              <span>Sign out all</span>
            </button>
          </div>
        </div>

        {sessionError && (
          <div className="alert alert-error" role="alert">
            {sessionError}
          </div>
        )}

        {loadingSessions ? (
          <p className="field-hint" style={{ margin: 0 }}>Loading active sessions...</p>
        ) : sessions.length === 0 ? (
          <p className="field-hint" style={{ margin: 0 }}>No active sessions found.</p>
        ) : (
          <div className="stack">
            {sessions.map((session) => {
              const Icon = session.clientType === 'extension' ? Puzzle : Laptop;
              return (
                <div className="session-row" key={session.id}>
                  <div className="session-device-icon" aria-hidden="true">
                    <Icon size={18} />
                  </div>
                  <div className="session-row-main">
                    <div className="row" style={{ gap: '0.5rem' }}>
                      <strong>{sessionDeviceLabel(session)}</strong>
                      {session.isCurrent && (
                        <span className="badge badge-success">This session</span>
                      )}
                    </div>
                    <div className="session-meta">
                      <span>Started {new Date(session.createdAt).toLocaleString()}</span>
                      <span>Last active {new Date(session.lastUsedAt).toLocaleString()}</span>
                      <span>Expires {new Date(session.expiresAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => setSessionToRevoke(session)}
                    disabled={revokingSession || revokingAll}
                  >
                    Revoke
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Chrome Extension Connection</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>
          You can sign in directly inside the Chrome extension popup using your email and
          password, or generate a one-click connection token below and paste it into the
          extension popup.
        </p>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="row">
          <button type="button" className="btn btn-primary" onClick={handleGenerateToken}>
            Generate Extension Connection Token
          </button>
          {extBundle && (
            <button type="button" className="btn" onClick={handleCopy}>
              {copied ? 'Copied!' : 'Copy Connection JSON'}
            </button>
          )}
        </div>

        {extBundle && (
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label className="form-label" htmlFor="ext-token-output">
              Paste into Extension → Connect via Token
            </label>
            <textarea
              id="ext-token-output"
              readOnly
              className="textarea"
              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}
              value={extBundle}
            />
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(sessionToRevoke)}
        title="Revoke this session?"
        description={`Sign out ${sessionToRevoke ? sessionDeviceLabel(sessionToRevoke) : 'this device'}? Its access will stop immediately.`}
        confirmLabel={revokingSession ? 'Revoking...' : 'Revoke session'}
        destructive
        onConfirm={() => void handleRevokeSession()}
        onCancel={() => setSessionToRevoke(null)}
      />
      <ConfirmDialog
        open={confirmRevokeAll}
        title="Sign out everywhere?"
        description="This revokes every active browser and extension session, including this one. You will need to sign in again."
        confirmLabel={revokingAll ? 'Signing out...' : 'Sign out all'}
        destructive
        onConfirm={() => void handleRevokeAllSessions()}
        onCancel={() => setConfirmRevokeAll(false)}
      />
    </div>
  );
}
