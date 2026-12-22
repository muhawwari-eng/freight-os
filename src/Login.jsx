import { useState } from "react";
import { Brand } from "./components/Brand";
import { PreferenceControls } from "./components/PreferenceControls";
import { useTranslation } from "react-i18next";

export default function Login({ onLogin, onBack, auth }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [mode, setMode] = useState("login");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const { data, error } = await auth.signInWithPassword({ email: email.trim(), password });
      if (error) { setMessage(error.code === "invalid_credentials" ? "Invalid email or password." : error.message); return; }
      await onLogin(data.user);
    } catch { setMessage("Could not sign in. Please try again."); }
    finally { setLoading(false); }
  }

  async function handleSignUp(e) {
    e.preventDefault();

    if (!email || !password) {
      setMessage("Please enter email and password.");
      return;
    }

    if (password.length < 6) {
      setMessage("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    setMessage("");
    try {
    const { data, error } = await auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          name: fullName || email.trim(),
        },
      },
    });

    if (error) {
      setMessage(error.message);
      return;
    }

    if (data.user && data.session) {
      await onLogin(data.user);
      return;
    }

    setMessage("Account created. Please check your email to confirm your account, then log in.");
    setMode("login");
    } catch { setMessage("Could not sign in. Please try again."); }
    finally { setLoading(false); }
  }

  return (
    <div className="loginPage">
      <div className="loginCard">
        <Brand />
        <PreferenceControls />
        {onBack && <button type="button" className="welcomeBack" onClick={onBack}>{t("Back to welcome")}</button>}

        <div className="loginTabs">
          <button
            type="button"
            className={mode === "login" ? "active" : ""}
            onClick={() => setMode("login")}
          >{t("Login")}</button>
          <button
            type="button"
            className={mode === "signup" ? "active" : ""}
            onClick={() => setMode("signup")}
          >{t("Create Account")}</button>
        </div>

        <h2>{mode === "login" ? t("Login") : t("Create Account")}</h2>
        <p className="smallText">
          {mode === "login"
            ? t("Enter your email and password to access the system.")
            : t("Create a new account. The admin role can be assigned from Supabase after registration.")}
        </p>

        {message && <p role="alert" className="welcomeError">{t(message)}</p>}
        <form onSubmit={mode === "login" ? handleLogin : handleSignUp} className="formGrid one">
          {mode === "signup" && (
            <div className="formGroup">
              <label>{t("Full Name")}</label>
              <input
                placeholder={t("Full name")}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
          )}

          <div className="formGroup">
            <label>{t("Email")}</label>
            <input
              type="email"
              autoComplete="username"
              placeholder={t("Email")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="formGroup">
            <label>{t("Password")}</label>
            <input
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder={t("Password")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button className="saveBtn" disabled={loading}>
            {loading ? t("Please wait...") : mode === "login" ? t("Login") : t("Create Account")}
          </button>
        </form>
      </div>
    </div>
  );
}
