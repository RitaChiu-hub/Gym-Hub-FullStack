import { useState } from "react";

const API = "http://localhost:3000/api";

/* ── Reset password: opened from the emailed link (?reset=token) ── */
function ResetPasswordPage({ token, onDone, onBack }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm]   = useState("");
  const [error, setError]       = useState("");
  const [saving, setSaving]     = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 8)  { setError("Password must be at least 8 characters."); return; }
    if (password !== confirm) { setError("Passwords do not match."); return; }

    setError("");
    setSaving(true);
    try {
      const res = await fetch(`${API}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (res.ok) onDone(data.message);
      else setError(data.error || "Something went wrong. Please try again.");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">🏋️</div>
        <h2 className="login-title">Reset Password</h2>
        <p className="login-subtitle">Choose a new password for your account.</p>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="new-password">New Password</label>
            <input
              type="password" id="new-password" value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              placeholder="At least 8 characters" autoComplete="new-password" required
            />
          </div>
          <div className="form-group">
            <label htmlFor="confirm-new-password">Confirm Password</label>
            <input
              type="password" id="confirm-new-password" value={confirm}
              onChange={(e) => { setConfirm(e.target.value); setError(""); }}
              placeholder="Re-enter your new password" autoComplete="new-password" required
            />
          </div>

          {error && <p className="login-error" role="alert">{error}</p>}

          <button type="submit" className="btn-button login-submit" disabled={saving}>
            {saving ? "Saving…" : "Reset Password"}
          </button>
        </form>

        <p className="auth-switch">
          Link expired?{" "}
          <button type="button" className="auth-switch-link" onClick={onBack}>Request a new one</button>
        </p>
      </div>
    </div>
  );
}

export default ResetPasswordPage;
