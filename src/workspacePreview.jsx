import { useState } from "react";
import { useTranslation } from "react-i18next";
import { t } from "./i18n";
import { ShieldCheck } from "lucide-react";
import { MobileNavigation } from "./components/MobileNavigation";
import { AppSidebar } from "./components/AppSidebar";
import { WorkspaceHeader } from "./components/WorkspaceHeader";
import { ShipmentsScreen } from "./screens/ShipmentsScreen";
import { ShipmentDetailsScreen } from "./screens/ShipmentDetailsScreen";
import { DashboardScreen } from "./screens/DashboardScreen";
import { BookingScreen } from "./screens/BookingScreen";
import { CustomersScreen } from "./screens/CustomersScreen";
import { SuppliersScreen } from "./screens/SuppliersScreen";
import { PortsScreen } from "./screens/PortsScreen";
import { TasksScreen } from "./screens/TasksScreen";
import { ApiScreen } from "./screens/ApiScreen";
import { ExchangeScreen } from "./screens/ExchangeScreen";
import { FinancePreview } from "./financePreview";
import { ReportsPreview } from "./reportsPreview";
import { OperationCenter } from "./screens/OperationCenter";
import { cancelShipment, reactivateShipment, recordCancellationRefund } from "./utils/cancellation";
import { isShipmentCancelled } from "./utils/shipmentStatus";
import { emptyBookingForm, getLocalTodayDateKey } from "./data/defaults";
import { calcSalesUsd, calcTotalCostUsd, getShipmentPaymentStatus, getTaskStatus } from "./utils/freight";
import "./styles/fsc-workspace.css";

const today = getLocalTodayDateKey();
const initialFiles = ["FCL", "Air", "RoadFull", "LCL", "FCL", "Road"].map((cargoType, index) => ({
  id: "SHP-2026-" + (103 - index), bookingNo: "BOOK-" + (500 + index), customer: ["Demo Trading", "Demo Industries", "Demo Export"][index % 3],
  line: ["Demo Sea Carrier", "Demo Airline", "Demo Road Carrier"][index % 3], cargoType, status: ["Booked", "In Transit", "Loading", "Arrived", "At Sea", "Booked"][index],
  pol: "Istanbul", pod: ["Jeddah", "Dubai", "Bucharest"][index % 3], entryDate: today, eta: today, qty: 2, containerType: "40HC", fx: 40,
  financialInvoices: [
    { id: "sale-" + index, invoiceNo: "SI-" + (103 - index), invoiceType: "Sale", party: ["Demo Trading", "Demo Industries", "Demo Export"][index % 3], category: "Freight Sale", amount: 2500 + index * 250, currency: "USD", invoiceDate: today },
    { id: "purchase-" + index, invoiceNo: "PI-" + (103 - index), invoiceType: "Purchase", party: ["Demo Sea Carrier", "Demo Airline", "Demo Road Carrier"][index % 3], category: cargoType === "Air" ? "Air Freight" : cargoType.startsWith("Road") ? "Land Freight" : "Ocean Freight", amount: 1500 + index * 150, currency: "USD", invoiceDate: today },
  ], payments: index === 0 ? [
    { id: "demo-receipt", invoiceId: "sale-0", purchaseType: "Customer Receipt", company: "Demo Trading", amount: 500, currency: "USD", paidDate: today },
    { id: "demo-carrier-payment", invoiceId: "purchase-0", purchaseType: "Ocean Freight", company: "Demo Sea Carrier", amount: 300, currency: "USD", paidDate: today },
  ] : [], tasks: [{ id: "task-" + index, title: "Loading Confirmation", status: "Pending", priority: "High", dueDate: today }], documents: [], timeline: [],
}));
const initialFilters = { customer: "all", line: "all", pol: "all", pod: "all", status: "all", cargoType: "all", paymentStatus: "all", entryMonth: "" };
const companies = [{ id: "s", name: "Demo Sea Carrier", type: "Shipping Line" }, { id: "a", name: "Demo Airline", type: "Airline" }, { id: "r", name: "Demo Road Carrier", type: "Road Transport" }];
const ports = [
  { code: "TRAMB", name: "Istanbul", country: "Turkey", locationType: "Seaport" },
  { code: "SAJED", name: "Jeddah", country: "Saudi Arabia", locationType: "Seaport" },
  { code: "IST", name: "Istanbul Airport", country: "Turkey", locationType: "Airport" },
  { code: "DXB", name: "Dubai Airport", country: "UAE", locationType: "Airport" },
];

export function WorkspacePreview({ user, onSignOut }) {
  useTranslation();
  const [tab, setTab] = useState("dashboard");
  const [files, setFiles] = useState(initialFiles);
  const [query, setQuery] = useState("");
  const [shipmentFilters, setFilters] = useState(initialFilters);
  const [file, setFile] = useState(null);
  const [bookingForm, setBookingForm] = useState({ ...emptyBookingForm, entryDate: today });
  const [taskFilter, setTaskFilter] = useState("open");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [fxSettings, setFxSettings] = useState({ mode: "manual", manualRate: 40, autoRate: 40, updatedAt: "Local preview" });
  const customers = [...new Set(files.map((shipment) => shipment.customer))].map((name, index) => ({ id: "customer-" + index, name, email: "", phone: "", country: "" }));
  const revenue = files.reduce((sum, shipment) => sum + calcSalesUsd(shipment, 40), 0);
  const costs = files.reduce((sum, shipment) => sum + calcTotalCostUsd(shipment, 40), 0);
  const totals = { shipments: files.length, fcl: 4, lcl: 3, revenue, costs, netProfit: revenue - costs, unpaid: files.length, atSea: 1, arrived: 1 };
  const taskDashboard = files.filter((shipment) => !isShipmentCancelled(shipment)).flatMap((shipment) => shipment.tasks || []).reduce((summary, task) => {
    const status = getTaskStatus(task);
    if (status === "Not Applicable") return summary;
    summary.total++;
    if (status === "Done") summary.done++;
    else { summary.pending++; if (status === "Due Soon") summary.dueSoon++; if (status === "Overdue") summary.overdue++; }
    return summary;
  }, { total: 0, pending: 0, dueSoon: 0, overdue: 0, done: 0 });
  const shown = files.filter((shipment) => (!query || [shipment.id, shipment.customer, shipment.bookingNo, shipment.line].join(" ").toLowerCase().includes(query.toLowerCase()))
    && Object.entries(shipmentFilters).every(([key, value]) => !value || value === "all" || (key === "entryMonth" ? shipment.entryDate.startsWith(value) : key === "paymentStatus" ? getShipmentPaymentStatus(shipment, 40) === value : shipment[key] === value)));
  const navigate = (key) => { setFile(null); setTab(key); };
  const openFile = (shipment) => { setFile(shipment); setTab("details"); };
  const lifecycle = (id, transform) => { const updated = transform(files.find((shipment) => shipment.id === id)); setFiles((previous) => previous.map((shipment) => shipment.id === id ? updated : shipment)); if (file?.id === id) setFile(updated); return true; };
  const cancellationProps = {
    onCancelShipment: (id, draft) => lifecycle(id, (shipment) => cancelShipment(shipment, draft, user?.email || "demo@fsc.local", 40)),
    onReactivateShipment: (id, reason) => lifecycle(id, (shipment) => reactivateShipment(shipment, reason, user?.email || "demo@fsc.local")),
    onRefund: (id, draft) => lifecycle(id, (shipment) => recordCancellationRefund(shipment, draft, user?.email || "demo@fsc.local", 40)),
  };
  const actionCenter = files.filter((shipment) => !isShipmentCancelled(shipment)).slice(0, 3).map((shipment, index) => ({ id: shipment.id, shipment, severity: index === 0 ? "high" : "warning", title: ["Confirm loading arrangement", "Review arrival documents", "Follow up on customer invoice"][index], type: "Operation", meta: shipment.bookingNo, detail: shipment.customer + " / " + shipment.pol + " - " + shipment.pod }));
  return <div className="shell">
    <MobileNavigation tab={tab} onNavigate={navigate} canSeeFinance canEditCore role="viewer" saveStatus="Local demo / No live data" onSignOut={onSignOut} />
    <AppSidebar tab={tab} onNavigate={navigate} canSeeFinance canEditCore role="viewer" onSignOut={onSignOut} activeFxRate={40} totals={totals} saveStatus="Local preview / Sample data" />
    <main className="main">
      <WorkspaceHeader tab={tab} email={user?.email || "FSC Logistics"} role="Local Preview" saveStatus="Sample Data">
        <div className="globalSearchBox"><input aria-label={t("Search shipments")} placeholder={t("Search shipment, booking, customer...")} value={query} onChange={(event) => { setQuery(event.target.value); setTab("shipments"); }} /></div>
        <button className="saveBtn" type="button" onClick={() => navigate("booking")}>+ {t("New Shipment")}</button>
      </WorkspaceHeader>
      <div className="previewStatusBar"><span><ShieldCheck size={14} aria-hidden="true" />{t("Local preview / No live data")}</span><span>FSC Logistics</span></div>
      {tab === "dashboard" && <DashboardScreen totals={totals} taskDashboard={taskDashboard} canSeeFinance shipments={files} activeFxRate={40} notifications={[]} actionCenter={actionCenter} openShipmentDetails={openFile}
        financialDashboard={{ customerRemaining: revenue, customerCollected: 0, supplierPaid: 0, supplierPayables: costs }} cashPosition={0}
        monthlyFinancialDashboard={{ sales: revenue, purchases: costs, expectedProfit: revenue - costs, cashIn: 0, cashOut: 0, shipments: files.length, receivableRemaining: revenue, payableRemaining: costs }}
        financialMonth={month} setFinancialMonth={setMonth} dashboardCharts={{ monthlyProfit: [{ name: today.slice(0, 7), value: revenue - costs }], monthlyCollections: [], topCustomers: [], expensesByCompany: [] }} />}
      {tab === "financialManagement" && <FinancePreview shipments={files} onChange={setFiles} />}
      {tab === "operationCenter" && <OperationCenter shipments={files} canEdit={false} onOpenShipment={openFile} />}
      {tab === "reports" && <ReportsPreview shipments={files} openShipmentDetails={openFile} />}
      {tab === "shipments" && <ShipmentsScreen userId="fsc-workspace-preview" query={query} setQuery={setQuery} shipmentFilters={shipmentFilters}
        resetShipmentFilters={() => { setQuery(""); setFilters(initialFilters); }} updateShipmentFilter={(key, value) => setFilters((previous) => ({ ...previous, [key]: value }))}
        customers={customers} suppliers={companies} ports={ports} setLineFilter={() => {}} canSeeFinance role="viewer" filtered={shown} activeFxRate={40} openShipmentDetails={openFile} />}
      {tab === "details" && file && <ShipmentDetailsScreen key={file.id} cancellationProps={cancellationProps} selectedShipment={file} activeFxRate={40} canSeeFinance canEditOperation={false} canEditCore={false} editForm={{}} setTab={navigate} role="admin" operationProps={{ canEdit: false }} />}
      {tab === "booking" && <BookingScreen bookingForm={bookingForm} customers={customers} suppliers={companies} ports={ports} updateBooking={(key, value) => setBookingForm((previous) => ({ ...previous, [key]: value }))}
        addShipmentFromForm={(event) => { event.preventDefault(); setFiles((previous) => [{ ...bookingForm, id: "DEMO-" + crypto.randomUUID().slice(0, 6), financialInvoices: [], payments: [], documents: [], tasks: [] }, ...previous]); navigate("shipments"); }} />}
      {tab === "customers" && <CustomersScreen canEditCore={false} customers={customers} shipments={files} activeFxRate={40} openShipmentDetails={openFile} role="viewer" />}
      {tab === "suppliers" && <SuppliersScreen canEditCore={false} suppliers={companies} shipments={files} activeFxRate={40} openShipmentDetails={openFile} role="viewer" />}
      {tab === "ports" && <PortsScreen canEditCore={false} ports={ports} role="viewer" />}
      {tab === "tasks" && <TasksScreen canEditOperation={false} taskFilter={taskFilter} setTaskFilter={setTaskFilter} taskDashboard={taskDashboard} shipments={files} notifications={[]} allTasks={[]} role="viewer" />}
      {tab === "api" && <ApiScreen canEditOperation={false} shipments={files} />}
      {tab === "exchange" && <ExchangeScreen activeFxRate={fxSettings.manualRate} fxSettings={fxSettings} setFxSettings={setFxSettings} updateAutoRate={() => setFxSettings((previous) => ({ ...previous, mode: "auto" }))} fxLoading={false} />}
    </main>
  </div>;
}
