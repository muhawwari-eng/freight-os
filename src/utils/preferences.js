export const preferencesKey = "fsc_ui_preferences_v1";
export const languages = ["en", "ar", "tr"];
export const themes = ["light", "dark", "system"];

export function normalizePreferences(value) {
  return { language: languages.includes(value?.language) ? value.language : "en", theme: themes.includes(value?.theme) ? value.theme : "system" };
}

export function readPreferences(storage) {
  try { return normalizePreferences(JSON.parse(storage.getItem(preferencesKey))); }
  catch { return normalizePreferences(null); }
}

export function effectiveTheme(theme, darkDevice) {
  return theme === "system" ? darkDevice ? "dark" : "light" : theme;
}

export function isPublicShareRoute(search) {
  const params = new URLSearchParams(search);
  return params.has("share") || params.has("shareToken");
}
