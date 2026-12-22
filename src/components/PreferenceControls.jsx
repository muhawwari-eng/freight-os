import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { Languages, Monitor, Moon, Sun } from "lucide-react";
import { PreferencesContext } from "../utils/preferenceContext";

export function PreferenceControls({ compact = false }) {
  const preferences = useContext(PreferencesContext);
  const { t } = useTranslation();
  if (!preferences) return null;
  const controls = <div className="preferenceControls">
    <fieldset><legend>{t("Language")}</legend><div className="languageChoices">{[["en", "English"], ["ar", "العربية"], ["tr", "Türkçe"]].map(([key, label]) => <button key={key} type="button" lang={key} dir="auto" aria-pressed={preferences.language === key} onClick={() => preferences.update({ language: key })}>{label}</button>)}</div></fieldset>
    <fieldset><legend>{t("Appearance")}</legend><div className="themeChoices">{[["light", "Light", Sun], ["dark", "Dark", Moon], ["system", "System", Monitor]].map(([key, label, Icon]) => <button type="button" key={key} title={t(label)} aria-label={t(label)} aria-pressed={preferences.theme === key} onClick={() => preferences.update({ theme: key })}><Icon size={17} aria-hidden="true" /><span>{t(label)}</span></button>)}</div></fieldset>
    {!preferences.saved && <p role="status">{t("Preferences apply now but could not be saved on this device.")}</p>}
  </div>;
  return compact ? <details className="preferenceMenu"><summary title={t("Language and appearance")} aria-label={t("Language and appearance")}><Languages size={19} aria-hidden="true" /></summary>{controls}</details> : controls;
}
