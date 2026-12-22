import { ArrowRight, LogIn, RefreshCw, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Brand } from "./Brand";
import { PreferenceControls } from "./PreferenceControls";

export function WelcomeScreen({ user, checking, busy, error, onContinue, onDifferentAccount, onSignIn, onRetry }) {
  const { t } = useTranslation();
  return <main className="welcomePage"><section className="welcomeCard">
    <Brand /><h1>{t("Welcome to FSC")}</h1>
    <PreferenceControls />
    <div className="welcomeAccount">
      {checking ? <p role="status">{t("Checking session...")}</p> : user ? <>
        <div className="rememberedAccount"><UserRound size={20} aria-hidden="true" /><bdi>{user.email || user.user_metadata?.name || t("Current account")}</bdi></div>
        <button type="button" className="saveBtn" disabled={busy} onClick={onContinue}><ArrowRight size={18} aria-hidden="true" />{t("Continue with current account")}</button>
        <button type="button" className="ghostBtn" disabled={busy} onClick={onDifferentAccount}><LogIn size={18} aria-hidden="true" />{t("Sign in with another account")}</button>
      </> : <button type="button" className="saveBtn" disabled={busy} onClick={onSignIn}><LogIn size={18} aria-hidden="true" />{t("Sign in")}</button>}
      {busy && <p role="status">{t("Please wait...")}</p>}
      {error && <div role="alert" className="welcomeError"><p>{t(error)}</p>{onRetry && <button type="button" onClick={onRetry}><RefreshCw size={16} aria-hidden="true" />{t("Try again")}</button>}</div>}
    </div>
  </section></main>;
}
