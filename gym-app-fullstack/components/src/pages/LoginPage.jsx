import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import ForgotPasswordPage from "./ForgotPasswordPage";
import ResetPasswordPage from "./ResetPasswordPage";

// A reset link looks like http://localhost:5173/?reset=<token>
const resetToken = new URLSearchParams(window.location.search).get("reset");

function LoginPage() {
  const { login, register, authError, clearError } = useAuth();
  const [mode, setMode] = useState(resetToken ? "reset" : "login");   // "login" | "register" | "forgot" | "reset"
  const [form, setForm] = useState({ username: "", email: "", password: "", confirmPassword: "", role: "member" });
  const [localError, setLocalError]   = useState("");
  const [successMsg, setSuccessMsg]   = useState("");

  const update = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setLocalError("");
    clearError();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === "register") {
      if (!/^[a-zA-Z]+$/.test(form.username)) { setLocalError("Username must contain letters only."); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) { setLocalError("Please enter a valid email address."); return; }
      if (form.password !== form.confirmPassword) { setLocalError("Passwords do not match."); return; }
      if (form.password.length < 8) { setLocalError("Password must be at least 8 characters."); return; }
        const ok = await register({ username: form.username, email: form.email, password: form.password });
    if (ok) {
      setSuccessMsg("Account created! Please sign in with your email.");
      setForm({ username: "", email: "", password: "", confirmPassword: "", role: "member" });
      setMode("login");
    }
  } else {
    login(form.email, form.password);
  }
};

  const switchMode = (next) => {
    setForm({ username: "", email: "", password: "", confirmPassword: "", role: "member" });
    setLocalError("");
    setSuccessMsg("");
    clearError();
    setMode(next);
  };

  // Remove ?reset=... from the address bar so the used link is not kept around
  const leaveResetPage = () => window.history.replaceState(null, "", window.location.pathname);

  const error = localError || authError;

  if (mode === "forgot") {
    return <ForgotPasswordPage onBack={() => switchMode("login")} />;
  }

  if (mode === "reset") {
    return (
      <ResetPasswordPage
        token={resetToken}
        onDone={(message) => { leaveResetPage(); switchMode("login"); setSuccessMsg(message); }}
        onBack={() => { leaveResetPage(); switchMode("forgot"); }}
      />
    );
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">🏋️</div>
        <h2 className="login-title">IronPeak Gym</h2>
        <p className="login-subtitle">
          {mode === "login" ? "Sign in to your account" : "Create a new account"}
        </p>

        <form className="login-form" onSubmit={handleSubmit}>
          {mode === "register" && (
            <div className="form-group">
              <label htmlFor="username">Username</label>
              <input type="text" id="username" name="username" value={form.username} onChange={update} placeholder="Letters only" required />
            </div>
          )}

          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input type="email" id="email" name="email" value={form.email} onChange={update} placeholder="you@example.com" autoComplete="email" required />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input type="password" id="password" name="password" value={form.password} onChange={update} placeholder="Enter your password" autoComplete={mode === "login" ? "current-password" : "new-password"} required />
          </div>

          {mode === "register" && (
            <>
              <div className="form-group">
                <label htmlFor="confirmPassword">Confirm Password</label>
                <input type="password" id="confirmPassword" name="confirmPassword" value={form.confirmPassword} onChange={update} placeholder="Re-enter your password" autoComplete="new-password" required />
              </div>
            </>
          )}

          {successMsg && <p className="login-success" role="status">{successMsg}</p>}
          {error      && <p className="login-error"   role="alert">{error}</p>}

          <button type="submit" className="btn-button login-submit">
            {mode === "login" ? "Sign In" : "Create Account"}
          </button>
        </form>
        <p className="auth-switch">
          {mode === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
          <button
            type="button"
            className="auth-switch-link"
            onClick={() => switchMode(mode === "login" ? "register" : "login")}
          >
            {mode === "login" ? "Register" : "Sign In"}
          </button>
        </p>
        {mode === "login" && (
          <p className="auth-switch">
            Forgot your password?{" "}
            <button type="button" className="auth-switch-link" onClick={() => switchMode("forgot")}>
              Reset password
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

export default LoginPage;