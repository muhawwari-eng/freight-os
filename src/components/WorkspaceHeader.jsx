import { getTitle } from "../utils/titles";
import { t } from "../i18n";
import { PreferenceControls } from "./PreferenceControls";

export function WorkspaceHeader({ tab, email, role, saveStatus, children }) {
  return <header className="hero">
    <div><h1>{t(getTitle(tab))}</h1><p className="userLine"><bdi>{email}</bdi> | {t(role)} | {t(saveStatus)}</p></div>
    <PreferenceControls compact />
    {children}
  </header>;
}
