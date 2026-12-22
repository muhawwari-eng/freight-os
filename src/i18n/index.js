import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { ar, tr } from "./catalog.js";

i18n.use(initReactI18next).init({
  lng: "en", fallbackLng: "en", supportedLngs: ["en", "ar", "tr"],
  resources: { en: { translation: {} }, ar: { translation: ar }, tr: { translation: tr } },
  keySeparator: false, nsSeparator: false, returnNull: false,
  interpolation: { escapeValue: false }, react: { useSuspense: false },
});

export const t = (key, options) => typeof key === "string" ? i18n.t(key, options) : key;
export const formatDateTime = (value) => new Date(value).toLocaleString(i18n.language === "ar" ? "ar" : i18n.language === "tr" ? "tr-TR" : "en-GB", { timeZone: "Europe/Istanbul" });
export default i18n;
