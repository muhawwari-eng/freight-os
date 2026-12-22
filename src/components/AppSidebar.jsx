import { t } from "../i18n/index.js";
import { LogOut } from "lucide-react";
import { Brand } from "./Brand";
import { money } from "../utils/freight";
import { navigationSections } from "../utils/navigation";

export function AppSidebar({ tab, onNavigate, canSeeFinance, canEditCore, role, onSignOut, activeFxRate, totals, saveStatus }) {
  return <aside className="sidebar">
    <Brand />
    <nav className="menu" aria-label={t("Main navigation")}>
      {navigationSections({ canSeeFinance, canEditCore, role }).map((section) => <div className="navSection" key={section.title}>
        <span className="navSectionTitle">{t(section.title)}</span>
        {section.links.map(([key, label, Icon]) => <button type="button" key={key} className={tab === key || key === "shipments" && tab === "details" ? "active" : ""}
          aria-current={tab === key || key === "shipments" && tab === "details" ? "page" : undefined} onClick={() => { onNavigate(key); window.scrollTo({ top: 0, behavior: "instant" }); }}><Icon size={18} strokeWidth={1.7} aria-hidden="true" /><span>{t(label)}</span></button>)}
      </div>)}
    </nav>
    {canSeeFinance && totals && <div className="sidebarSummary">
      <h4>{t("Financial Summary")}</h4>
      <p>{t("FX")} <b>{activeFxRate}</b></p>
      <p>{t("Revenue")} <b>{money(totals.revenue)}</b></p>
      <p>{t("Total Costs")} <b>{money(totals.costs)}</b></p>
      <p>{t("Net")} <b className="green">{money(totals.netProfit)}</b></p>
      <div className="sidebarCounts"><span>{t("Unpaid")} <b>{totals.unpaid}</b></span><span>{t("At Sea")} <b>{totals.atSea}</b></span><span>{t("Arrived")} <b>{totals.arrived}</b></span></div>
    </div>}
    <footer className="sidebarFooter"><small title={t(saveStatus)}>{t(saveStatus)}</small><button type="button" className="logoutBtn" onClick={onSignOut}><LogOut size={17} aria-hidden="true" />{t("Logout")}</button></footer>
  </aside>;
}
