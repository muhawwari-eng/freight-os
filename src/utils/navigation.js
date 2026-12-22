import { Activity, Anchor, ArrowLeftRight, Building2, ClipboardList, FilePlus2, FileText, LayoutDashboard, Package, Radio, Settings, Users, Wallet } from "lucide-react";

export function navigationSections({ canSeeFinance, canEditCore, role }) {
  return [
    { title: "Workspace", links: [["dashboard", "Dashboard", LayoutDashboard], ["shipments", "Shipments", Package], ["operationCenter", "Operation Center", Activity], ["tasks", "Tasks / Reminders", ClipboardList], ...(canEditCore ? [["booking", "New Booking", FilePlus2]] : [])] },
    { title: "Accounts", links: [...(canSeeFinance ? [["financialManagement", "Financial Management", Wallet]] : []), ["reports", "Reports", FileText], ["customers", "Customers", Users], ["suppliers", "Companies", Building2]] },
    { title: "Administration", links: [...(canSeeFinance ? [["exchange", "Exchange Rate", ArrowLeftRight]] : []), ["ports", "Ports", Anchor], ["api", "API Center", Radio], ...(role === "admin" ? [["audit", "Audit Log", ClipboardList], ["settings", "Settings", Settings]] : [])] },
  ];
}
