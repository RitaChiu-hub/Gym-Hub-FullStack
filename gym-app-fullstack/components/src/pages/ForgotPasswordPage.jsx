import { useState } from "react";

const API = "http://localhost:3000/api";

/* ── Forgot password: ask for an email and send a reset link ── */
function ForgotPasswordPage({ onBack }) {
  const [email, setEmail]     = useState("");
  const [message, setMessage] = useState("");
  const [error, setError]     = useState("");
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSending(true);
    try {
      const res = await fetch(`${API}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (res.ok) setMessage(data.message);
      else setError(data.error || "Something went wrong. Please try again.");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">🏋️</div>
        <h2 className="login-title">Forgot Password</h2>
        <p className="login-subtitle">Enter your email and we’ll send you a link to reset your password.</p>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="forgot-email">Email</label>
            <input
              type="email" id="forgot-email" value={email}
              onChange={(e) => { setEmail(e.target.value); setError(""); }}
              placeholder="you@example.com" autoComplete="email" required
            />
          </div>

          {message && <p className="login-success" role="status">{message}</p>}
          {error   && <p className="login-error"   role="alert">{error}</p>}

          <button type="submit" className="btn-button login-submit" disabled={sending}>
            {sending ? "Sending…" : "Send Reset Link"}
          </button>
        </form>

        <p className="auth-switch">
          Remembered it?{" "}
          <button type="button" className="auth-switch-link" onClick={onBack}>Sign In</button>
        </p>
      </div>
    </div>
  );
}

export default ForgotPasswordPage;
