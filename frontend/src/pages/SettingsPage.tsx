import { useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function SettingsPage() {
  const { user } = useAuth();
  const [extBundle, setExtBundle] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    </div>
  );
}
