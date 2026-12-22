import { useEffect, useLayoutEffect, useState } from "react";
import i18n from "../i18n";
import { effectiveTheme, normalizePreferences, preferencesKey, readPreferences } from "../utils/preferences";

import { PreferencesContext } from "../utils/preferenceContext";

export function PreferencesProvider({ children }) {
  const [preferences, setPreferences] = useState(() => {
    try { return readPreferences(window.localStorage); } catch { return normalizePreferences(null); }
  });
  const [darkDevice, setDarkDevice] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [saved, setSaved] = useState(true);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const change = () => setDarkDevice(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.lang = preferences.language;
    document.documentElement.dir = preferences.language === "ar" ? "rtl" : "ltr";
    document.documentElement.dataset.theme = effectiveTheme(preferences.theme, darkDevice);
    void i18n.changeLanguage(preferences.language);
  }, [preferences, darkDevice]);
  const update = (change) => {
    const next = normalizePreferences({ ...preferences, ...change });
    setPreferences(next);
    try { window.localStorage.setItem(preferencesKey, JSON.stringify(next)); setSaved(true); }
    catch { setSaved(false); }
  };
  return <PreferencesContext.Provider value={{ ...preferences, effectiveTheme: effectiveTheme(preferences.theme, darkDevice), update, saved }}>{children}</PreferencesContext.Provider>;
}
