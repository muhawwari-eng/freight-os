import { useEffect, useRef, useState } from "react";
import { getTitle } from "../utils/titles";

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
  const main = [["shipments", "Files", "▤"], ["operationCenter", "Operations", "✓"], ...(canSeeFinance ? [["financialManagement", "Finance", "$"]] : []), ["reports", "Reports", "▥"]];
  const links = [["dashboard", "Dashboard"], ["shipments", "Shipments"], ["operationCenter", "Operation Center"],
    ...(canSeeFinance ? [["financialManagement", "Financial Management"]] : []),
    ["reports", "Reports"], ...(canEditCore ? [["booking", "New Booking"]] : []),
    ["customers", "Customers"], ["suppliers", "Companies"], ["tasks", "Tasks / Reminders"],
    ...(canSeeFinance ? [["exchange", "Exchange Rate"]] : []), ["ports", "Ports"], ["api", "API Center"],
    ...(role === "admin" ? [["audit", "Audit Log"], ["settings", "Settings"]] : [])];
  return <>
    <header className="mobileAppHeader">
      <div><strong>Freight OS</strong><span>{getTitle(tab)}</span></div>
      <button type="button" className="mobileMenuButton" title="All sections" aria-label="Open navigation menu" onClick={() => setMenuOpen(true)}>☰</button>
    </header>
    <nav className="mobileBottomNav" aria-label="Mobile navigation">
      {main.map(([key, label, icon]) => <button key={key} type="button" className={tab === key || key === "shipments" && tab === "details" ? "active" : ""} aria-current={tab === key || key === "shipments" && tab === "details" ? "page" : undefined} onClick={() => navigate(key)}><span aria-hidden="true">{icon}</span><small>{label}</small></button>)}
      <button type="button" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><span aria-hidden="true">☰</span><small>More</small></button>
    </nav>
    {menuOpen && <dialog ref={dialog} className="mobileMenuDialog" aria-labelledby="mobile-menu-title" onCancel={(event) => { event.preventDefault(); setMenuOpen(false); }}>
      <header><h2 id="mobile-menu-title">Freight OS</h2><button type="button" className="ghostBtn" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)}>×</button></header>
      <nav aria-label="All sections">{links.map(([key, label]) => <button type="button" key={key} className={tab === key ? "active" : ""} onClick={() => navigate(key)}>{label}</button>)}</nav>
      <footer><small>{saveStatus}</small><button type="button" className="ghostBtn" onClick={() => { setMenuOpen(false); onSignOut(); }}>Logout</button></footer>
    </dialog>}
  </>;
}
