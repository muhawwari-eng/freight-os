import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { WelcomeScreen } from "./WelcomeScreen";
import Login from "../Login";

export function SessionGate({ auth, children }) {
  useTranslation();
  const [session, setSession] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [stage, setStage] = useState("welcome");
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    let eventReceived = false;
    // Auth callbacks stay synchronous; API calls run outside the callback.
    const { data: { subscription } } = auth.onAuthStateChange((event, next) => {
      if (!alive) return;
      eventReceived = true;
      setSession(next);
      setChecking(false);
      setActiveId((previous) => previous === next?.user.id ? previous : null);
      if (event === "SIGNED_OUT") setStage("welcome");
    });
    auth.getSession().then(({ data, error: failure }) => {
      if (!alive || eventReceived) return;
      if (failure) setError("Could not check your session. Please try again.");
      else setSession(data.session);
      setChecking(false);
    }).catch(() => { if (alive) { setChecking(false); setError("Could not check your session. Please try again."); } });
    return () => { alive = false; subscription.unsubscribe(); };
  }, [auth, attempt]);

  async function continueAccount() {
    setBusy(true); setError("");
    try {
      const { data, error: failure } = await auth.getUser();
      const { data: current, error: sessionError } = await auth.getSession();
      if (failure || sessionError || !data.user || data.user.id !== current.session?.user.id) throw new Error("expired");
      setSession(current.session); setActiveId(data.user.id);
    } catch { setError("Your session has expired. Please sign in again."); }
    finally { setBusy(false); }
  }
  async function differentAccount() {
    setBusy(true); setError("");
    try {
      const { error: failure } = await auth.signOut({ scope: "local" });
      if (failure) throw failure;
      setSession(null); setActiveId(null); setStage("login");
    } catch { setError("Could not sign out. Your current account is still active."); }
    finally { setBusy(false); }
  }
  async function signedIn() {
    setStage("welcome");
    await continueAccount();
  }
  if (session?.user.id && activeId === session.user.id) return children(session.user);
  if (stage === "login" && !session?.user) return <Login onLogin={signedIn} auth={auth} onBack={() => { setError(""); setStage("welcome"); }} />;
  return <WelcomeScreen user={session?.user} checking={checking} busy={busy} error={error} onContinue={continueAccount} onDifferentAccount={differentAccount}
    onSignIn={() => setStage("login")} onRetry={error && !session ? () => { setError(""); setChecking(true); setAttempt((previous) => previous + 1); } : undefined} />;
}
