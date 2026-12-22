export function getTitle(tab) {
  const titles = {
    dashboard: "Dashboard",
    shipments: "Shipments",
    customers: "Customers",
    suppliers: "Companies",
    booking: "New Booking",
    transport: "Local Transport",
    expenses: "Expenses",
    payments: "Payments & Purchases",
    receivables: "Receivables",
    financialManagement: "Financial Management",
    tasks: "Tasks / Reminders",
    operationCenter: "Operation Center",
    exchange: "Exchange Rate",
    ports: "Ports",
    reports: "Reports",
    audit: "Audit Log",
    settings: "Settings",
    api: "API Center",
    details: "Shipment Details",
  };
  return titles[tab] || "FSC Logistics";
}
