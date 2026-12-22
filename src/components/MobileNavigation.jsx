import { t } from "../i18n/index.js";
import { useEffect, useRef, useState } from "react";
import { getTitle } from "../utils/titles";
import { Activity, Ellipsis, FileText, Menu, Package, Wallet, X } from "lucide-react";
import { Brand } from "./Brand";
import { navigationSections } from "../utils/navigation";
import { PreferenceControls } from "./PreferenceControls";

export function MobileNavigation({ tab, onNavigate, canSeeFinance, canEditCore, role, onSignOut, saveStatus }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    if (!menuOpen) return;
    const target = dialog.current;
    target.showModal();
    return () => target.close();
  }, [menuOpen]);
  const navigate = (key) => {
    setMenuOpen(false);
    onNavigate(key);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const main = [["shipments", "Files", Package], ["operationCenter", "Operations", Activity], ...(canSeeFinance ? [["financialManagement", "Finance", Wallet]] : []), ["reports", "Reports", FileText]];
  const links = navigationSections({ canSeeFinance, canEditCore, role }).flatMap((section) => section.links);
  return <>
    <header className="mobileAppHeader">
      <div className="mobileAppIdentity"><Brand compact /><span className="mobilePageTitle">{t(getTitle(tab))}</span></div>
      <PreferenceControls compact />
      <button type="button" className="mobileMenuButton" title={t("All sections")} aria-label={t("Open navigation menu")} onClick={() => setMenuOpen(true)}><Menu size={22} aria-hidden="true" /></button>
    </header>
    <nav className="mobileBottomNav" aria-label={t("Mobile navigation")}>
      {main.map(([key, label, Icon]) => <button key={key} type="button" className={tab === key || key === "shipments" && tab === "details" ? "active" : ""} aria-current={tab === key || key === "shipments" && tab === "details" ? "page" : undefined} onClick={() => navigate(key)}><Icon size={21} aria-hidden="true" /><small>{t(label)}</small></button>)}
      <button type="button" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Ellipsis size={21} aria-hidden="true" /><small>{t("More")}</small></button>
    </nav>
    {menuOpen && <dialog ref={dialog} className="mobileMenuDialog" aria-labelledby="mobile-menu-title" onCancel={(event) => { event.preventDefault(); setMenuOpen(false); }}>
      <header><h2 id="mobile-menu-title">{t("FSC Logistics")}</h2><button type="button" className="ghostBtn" aria-label={t("Close navigation menu")} onClick={() => setMenuOpen(false)}><X size={20} aria-hidden="true" /></button></header>
      <nav aria-label={t("All sections")}>{links.map(([key, label]) => <button type="button" key={key} className={tab === key ? "active" : ""} onClick={() => navigate(key)}>{t(label)}</button>)}</nav>
      <footer><small>{saveStatus}</small><button type="button" className="ghostBtn" onClick={() => { setMenuOpen(false); onSignOut(); }}>{t("Logout")}</button></footer>
    </dialog>}
  </>;
}
