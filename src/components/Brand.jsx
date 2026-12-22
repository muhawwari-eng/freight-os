import { t } from "../i18n/index.js";
export function Brand({ compact = false }) {
  return <div className={"fscBrand" + (compact ? " compact" : "")}>
    <img src="/fsc-logistics.png" alt="FSC Lojistik" width="52" height="64" />
    <div><strong>{t("FSC")}</strong><span>{t("LOGISTICS")}</span></div>
  </div>;
}
