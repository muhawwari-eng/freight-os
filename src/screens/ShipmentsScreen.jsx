import { t } from "../i18n/index.js";
import { useMemo, useState } from "react";
import { CalendarDays, Columns3, Filter, LayoutList, TableProperties, X } from "lucide-react";
import { fiscalShipmentView, shipmentFiscalGroup } from "../utils/fiscalYears";
import { useSmallScreen } from "../utils/responsive";
import { isShipmentCancelled } from "../utils/shipmentStatus";
import { moveShipmentColumn, normalizeShipmentColumns, shipmentColumns } from "../utils/shipmentColumns";
import { CustomerSelect, FormField, PortSelect } from "../components/freightComponents";
import { calcNetProfit, calcSalesUsd, calcTotalCostUsd, getDaysLeft, getMissingDocumentTypes, getPaymentSummary, getShipmentBillableQty, getShipmentCalendarEvents, getShipmentHealth, getShipmentLoadDescription, getShipmentPaymentStatus, getShipmentUnitLabel, money } from "../utils/freight";

function SortHeader({ label, sortKey, sortConfig, onSort }) {
  const active = sortConfig.key === sortKey;
  const direction = active ? sortConfig.direction : null;

  return (
    <th aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}>
      <button className={`sortHeader ${active ? "active" : ""}`} type="button" onClick={() => onSort(sortKey)}>
        <span>{t(label)}</span>
        <span className="sortArrow" aria-hidden="true">{active ? (direction === "asc" ? "^" : "v") : "-"}</span>
      </button>
    </th>
  );
}

function getSortValue(shipment, key, activeFxRate) {
  if (key === "route") return `${shipment.pol || ""} ${shipment.pod || ""}`;
  if (key === "containers") return getShipmentBillableQty(shipment);
  if (key === "buy") return calcTotalCostUsd(shipment, activeFxRate);
  if (key === "sell") return calcSalesUsd(shipment, activeFxRate);
  if (key === "profit") return calcNetProfit(shipment, activeFxRate);
  if (key === "paymentStatus") return getShipmentPaymentStatus(shipment, activeFxRate);
  return shipment[key] || "";
}

export function ShipmentsScreen({ fiscal, userId, resetShipmentFilters, query, setQuery, shipmentFilters, customers, updateShipmentFilter, suppliers, setLineFilter, ports, canSeeFinance, role, filtered, openShipmentDetails, activeFxRate, deleteShipment, bulkUpdateShipments }) {
  const [sortConfig, setSortConfig] = useState({ key: "entryDate", direction: "desc" });
  const [viewMode, setViewMode] = useState("auto");
  const smallScreen = useSmallScreen();
  const effectiveViewMode = viewMode === "auto" ? smallScreen ? "mobile" : "table" : viewMode;
  const [savedView, setSavedView] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fileScope, setFileScope] = useState("workspace");
  const filterLabels = { customer: "Customer", line: "Company / Line", pol: "POL", pod: "POD", entryMonth: "Entry Month", status: "Status", cargoType: "Cargo Type", paymentStatus: "Payment" };
  const activeFilters = Object.entries(shipmentFilters).filter(([, value]) => value && value !== "all");
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState("Booked");
  const storageKey = "freight_shipment_columns_v1_" + (userId || "local");
  const [columnSettings, setColumnSettings] = useState(() => {
    try { return normalizeShipmentColumns(JSON.parse(localStorage.getItem(storageKey))); }
    catch { return normalizeShipmentColumns(null); }
  });
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [columnSaveError, setColumnSaveError] = useState("");
  const availableColumns = columnSettings.order.map((key) => shipmentColumns.find((column) => column.key === key))
    .filter((column) => !column.financial || canSeeFinance);
  const visibleColumns = availableColumns.filter((column) => !columnSettings.hidden.includes(column.key));

  function saveColumns(next) {
    setColumnSettings(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setColumnSaveError(""); }
    catch { setColumnSaveError("Column changes apply now but could not be saved in this browser."); }
  }

  function renderColumn(shipment, key) {
    if (key === "id") return <><b>{shipment.id}</b>{fiscal && shipmentFiscalGroup(shipment, fiscal.year, fiscal.startMonth) === "carried" && <small className="carriedFileTag">{t("Open From Previous Year")}</small>}</>;
    if (key === "health") return renderHealth(shipment);
    if (key === "cargoType") return <span className={`typeBadge ${(shipment.cargoType || "FCL").toLowerCase()}`}>{shipment.cargoType || t("FCL")}</span>;
    if (key === "containers") return <>{getShipmentLoadDescription(shipment)}<br /><small>{getShipmentBillableQty(shipment)} {getShipmentUnitLabel(shipment)}</small></>;
    if (key === "vessel") return shipment.cargoType === "Air" ? "-" : shipment.vessel || "Not set";
    if (key === "route") return shipment.pol + " - " + shipment.pod;
    if (key === "status") return <span className="badge">{t(shipment.status)}</span>;
    if (key === "paymentStatus") return <span className="paymentBadge">{t(getShipmentPaymentStatus(shipment, activeFxRate))}</span>;
    if (["buy", "sell", "profit"].includes(key)) return money(getSortValue(shipment, key, activeFxRate));
    return shipment[key] || "Not set";
  }

  function sortBy(key) {
    setSortConfig((current) => ({
      key,
      direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  }

  const viewFilteredShipments = useMemo(() => {
    const scoped = fiscal ? fiscalShipmentView(filtered, fiscal.year, fiscal.startMonth, fileScope) : filtered;
    return scoped.filter((shipment) => {
      if (savedView === "all") return true;
      if (savedView === "active") return !isShipmentCancelled(shipment) && shipment.status !== "Completed";
      if (savedView === "cancelled") return isShipmentCancelled(shipment);
      if (savedView === "arriving") {
        if (isShipmentCancelled(shipment)) return false;
        const days = getDaysLeft(shipment.eta);
        return days !== null && days >= 0 && days <= 7;
      }
      if (savedView === "unpaid") return getPaymentSummary(shipment, activeFxRate).receivableRemaining > 0.01;
      if (savedView === "negativeProfit") return calcNetProfit(shipment, activeFxRate) < 0;
      if (savedView === "missingDocs") return !isShipmentCancelled(shipment) && getMissingDocumentTypes(shipment).length > 0;
      return true;
    });
  }, [activeFxRate, filtered, savedView, fiscal, fileScope]);

  const sortedShipments = useMemo(() => {
    const direction = sortConfig.direction === "asc" ? 1 : -1;
    return [...viewFilteredShipments].sort((left, right) => {
      const leftValue = getSortValue(left, sortConfig.key, activeFxRate);
      const rightValue = getSortValue(right, sortConfig.key, activeFxRate);
      const leftEmpty = leftValue === "" || leftValue === null || leftValue === undefined;
      const rightEmpty = rightValue === "" || rightValue === null || rightValue === undefined;

      if (leftEmpty !== rightEmpty) return leftEmpty ? 1 : -1;
      if (typeof leftValue === "number" && typeof rightValue === "number") return (leftValue - rightValue) * direction;
      return String(leftValue).localeCompare(String(rightValue), undefined, { numeric: true, sensitivity: "base" }) * direction;
    });
  }, [activeFxRate, sortConfig, viewFilteredShipments]);

  const kanbanStatuses = ["Draft", "Booked", "Loading", "In Transit", "At Sea", "At Port", "Arrived", "Completed"];
  const calendarEvents = useMemo(() => getShipmentCalendarEvents(sortedShipments).slice(0, 80), [sortedShipments]);
  const savedViews = [
    ["all", "All"],
    ["active", "Active Files"],
    ["cancelled", "Cancelled Files"],
    ["arriving", "Arriving 7 Days"],
    ["unpaid", "Open Receivables"],
    ["negativeProfit", "Negative Profit"],
    ["missingDocs", "Missing Docs"],
  ];

  function toggleSelected(id, checked) {
    setSelectedIds((previous) => checked ? [...new Set([...previous, id])] : previous.filter((item) => item !== id));
  }

  function renderHealth(shipment) {
    const health = getShipmentHealth(shipment, activeFxRate);
    return (
      <span className={`healthPill ${health.status.toLowerCase()}`} title={health.reasons.join(", ")}>
        {health.score} {t(health.status)}
      </span>
    );
  }

  return (
          <section className="panel">
            <div className="panelHead">
              <div>
                <h2>{t("Shipment List")}</h2>
                <p>{t("Search and filter all shipment records.")}</p>
              </div>
              <div className="actions">
                {effectiveViewMode === "table" && <button className="ghostBtn" type="button" aria-expanded={columnsOpen} aria-controls="shipment-column-settings" onClick={() => setColumnsOpen((previous) => !previous)}>{t("Columns")}</button>}
                <button className="ghostBtn" onClick={resetShipmentFilters}>{t("Clear Filters")}</button>
              </div>
            </div>

            {columnsOpen && effectiveViewMode === "table" && <section id="shipment-column-settings" className="shipmentColumnSettings">
              <div className="panelHead"><h3>{t("Table Columns")}</h3><div className="actions">
                <button type="button" className="ghostBtn" onClick={() => saveColumns(normalizeShipmentColumns(null))}>{t("Restore Defaults")}</button>
                <button type="button" className="ghostBtn" onClick={() => setColumnsOpen(false)}>{t("Done")}</button>
              </div></div>
              <ol className="shipmentColumnList">
                {availableColumns.map((column, index) => <li key={column.key}>
                  <label><input type="checkbox" checked={!columnSettings.hidden.includes(column.key)} disabled={column.key === "id"} onChange={(event) => saveColumns({ ...columnSettings, hidden: event.target.checked ? columnSettings.hidden.filter((key) => key !== column.key) : [...columnSettings.hidden, column.key] })} />{t(column.label)}</label>
                  <div className="actions">
                    <button type="button" className="ghostBtn columnMove" aria-label={"Move " + column.label + " up"} title={t("Move up")} disabled={index === 0} onClick={() => {
                      const previousKey = availableColumns[index - 1]?.key;
                      saveColumns(moveShipmentColumn(columnSettings, column.key, columnSettings.order.indexOf(previousKey) - columnSettings.order.indexOf(column.key)));
                    }}>↑</button>
                    <button type="button" className="ghostBtn columnMove" aria-label={"Move " + column.label + " down"} title={t("Move down")} disabled={index === availableColumns.length - 1} onClick={() => {
                      const nextKey = availableColumns[index + 1]?.key;
                      saveColumns(moveShipmentColumn(columnSettings, column.key, columnSettings.order.indexOf(nextKey) - columnSettings.order.indexOf(column.key)));
                    }}>↓</button>
                  </div>
                </li>)}
              </ol>
              {columnSaveError && <p role="alert">{columnSaveError}</p>}
            </section>}
            <div className="shipmentSearchToolbar"><input aria-label={t("Search shipments")} placeholder={t("Shipment, customer, vessel...")} value={query} onChange={(event) => setQuery(event.target.value)} />
              <button type="button" className="ghostBtn" aria-expanded={filtersOpen} aria-controls="shipment-advanced-filters" onClick={() => setFiltersOpen((value) => !value)}><Filter size={16} />{t("Filters")}{activeFilters.length > 0 && <span className="badge">{activeFilters.length}</span>}</button>
              <span className="shipmentResultCount">{sortedShipments.length} {t("files")}</span>
            </div>
            {activeFilters.length > 0 && <div className="activeFilterChips">{activeFilters.map(([key, value]) => <button key={key} type="button" className="ghostBtn" aria-label={t("Remove Filter") + ": " + t(filterLabels[key])} onClick={() => { updateShipmentFilter(key, key === "entryMonth" ? "" : "all"); if (key === "line") setLineFilter("all"); }}><span>{t(filterLabels[key])}: {t(value)}</span><X size={13} /></button>)}</div>}
            <div id="shipment-advanced-filters" hidden={!filtersOpen}><div className="filtersGrid">
              <FormField label={t("Customer")}><CustomerSelect value={shipmentFilters.customer} customers={[{ id: "all", name: "all" }, ...customers]} onChange={(value) => updateShipmentFilter("customer", value)} /></FormField>
              <FormField label={t("Company / Line")}><select value={shipmentFilters.line} onChange={(e) => { updateShipmentFilter("line", e.target.value); setLineFilter(e.target.value); }}><option value="all">{t("All Lines")}</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.name}>{supplier.name}</option>)}</select></FormField>
              <FormField label={t("POL")}><PortSelect value={shipmentFilters.pol} ports={[{ code: "all", name: "All Ports", country: "" }, ...ports]} onChange={(value) => updateShipmentFilter("pol", value)} /></FormField>
              <FormField label={t("POD")}><PortSelect value={shipmentFilters.pod} ports={[{ code: "all", name: "All Ports", country: "" }, ...ports]} onChange={(value) => updateShipmentFilter("pod", value)} /></FormField>
              <FormField label={t("Entry Month")}><input type="month" value={shipmentFilters.entryMonth || ""} onChange={(e) => updateShipmentFilter("entryMonth", e.target.value)} /></FormField>
              <FormField label={t("Status")}><select value={shipmentFilters.status} onChange={(e) => updateShipmentFilter("status", e.target.value)}><option value="all">{t("All Statuses")}</option><option value="Draft">{t("Draft")}</option><option value="Booked">{t("Booked")}</option><option value="Loading">{t("Loading")}</option><option value="In Transit">{t("In Transit")}</option><option value="At Sea">{t("At Sea")}</option><option value="At Port">{t("At Port")}</option><option value="Arrived">{t("Arrived")}</option><option value="Completed">{t("Completed")}</option><option value="Cancelled">{t("Cancelled")}</option></select></FormField>
              <FormField label={t("Cargo Type")}><select value={shipmentFilters.cargoType} onChange={(e) => updateShipmentFilter("cargoType", e.target.value)}><option value="all">{t("All Types")}</option><option value="FCL">{t("FCL")}</option><option value="LCL">{t("LCL Sea")}</option><option value="Air">{t("Air Freight")}</option><option value="RoadFull">{t("Road Full Truck")}</option><option value="Road">{t("Road Partial")}</option><option value="CrossFCL">{t("Cross FCL")}</option><option value="Cross">{t("Cross Partial")}</option></select></FormField>
              <FormField label={t("Payment")}><select value={shipmentFilters.paymentStatus} onChange={(e) => updateShipmentFilter("paymentStatus", e.target.value)}><option value="all">{t("All Payments")}</option><option value="Unpaid">{t("Unpaid")}</option><option value="Partially Paid">{t("Partially Paid")}</option><option value="Fully Paid">{t("Fully Paid")}</option></select></FormField>
            </div>

            </div>
            <div className="workspaceBar">
              <div className="segmented">
                {[["table", TableProperties], ["kanban", Columns3], ["calendar", CalendarDays], ["mobile", LayoutList]].map(([mode, Icon]) => (
                  <button key={mode} className={effectiveViewMode === mode ? "active" : ""} aria-label={t(mode)} title={t(mode)} aria-pressed={effectiveViewMode === mode} type="button" onClick={() => setViewMode(mode)}><Icon size={17} /></button>
                ))}
              </div>
              {fiscal && <select aria-label={t("File Archive")} value={fileScope} onChange={(event) => setFileScope(event.target.value)}><option value="workspace">{t("Current Year & Open Files")}</option><option value="carried">{t("Open From Previous Years")}</option><option value="archive">{t("Previous Years Archive")}</option></select>}
              <select aria-label={t("Shipment View")} value={savedView} onChange={(event) => setSavedView(event.target.value)}>{savedViews.map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select>
              {role === "admin" && selectedIds.length > 0 && (
                <div className="bulkActions">
                  <select value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value)}>
                    {kanbanStatuses.map((status) => <option key={status} value={status}>{t(status)}</option>)}
                  </select>
                  <button className="saveBtn" type="button" onClick={() => { bulkUpdateShipments(selectedIds, { status: bulkStatus }); setSelectedIds([]); }}>{t("Update")} {selectedIds.length}</button>
                </div>
              )}
            </div>

            {effectiveViewMode === "table" && <div className="tableWrap">
              <table>
                <thead><tr>
                  {role === "admin" && <th>{t("Select")}</th>}
                  {visibleColumns.map((column) => column.key === "health"
                    ? <th key={column.key}>{t(column.label)}</th>
                    : <SortHeader key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig} onSort={sortBy} />)}
                  {role === "admin" && <th>{t("Action")}</th>}
                </tr></thead>
                <tbody>
                  {sortedShipments.map((shipment) => <tr key={shipment.id} onClick={() => openShipmentDetails(shipment)}>
                    {role === "admin" && <td onClick={(event) => event.stopPropagation()}><input aria-label={"Select " + shipment.id} type="checkbox" checked={selectedIds.includes(shipment.id)} onChange={(event) => toggleSelected(shipment.id, event.target.checked)} /></td>}
                    {visibleColumns.map((column) => <td key={column.key}>{renderColumn(shipment, column.key)}</td>)}
                    {role === "admin" && <td><button className="dangerBtn" disabled={isShipmentCancelled(shipment) || Boolean(shipment.cancellationHistory?.length)} onClick={(event) => { event.stopPropagation(); deleteShipment(shipment.id); }}>{t("Delete")}</button></td>}
                  </tr>)}
                  {!sortedShipments.length && <tr><td colSpan={visibleColumns.length + (role === "admin" ? 2 : 0)}>{t("No shipments found.")}</td></tr>}
                </tbody>
              </table>
            </div>}

            {effectiveViewMode === "kanban" && (
              <div className="kanbanBoard">
                {[...kanbanStatuses, "Cancelled"].map((status) => (
                  <div className="kanbanColumn" key={status}>
                    <h3>{t(status)} <span>{sortedShipments.filter((shipment) => shipment.status === status).length}</span></h3>
                    {sortedShipments.filter((shipment) => shipment.status === status).map((shipment) => (
                      <button className="kanbanCard" key={shipment.id} type="button" onClick={() => openShipmentDetails(shipment)}>
                        <b>{shipment.id}</b>
                        <span>{shipment.customer || t("No customer")}</span>
                        <small>{shipment.pol} - {shipment.pod}</small>
                        {renderHealth(shipment)}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {effectiveViewMode === "calendar" && (
              <div className="calendarList">
                {calendarEvents.map((event) => (
                  <button className="calendarEvent" key={event.id} type="button" onClick={() => openShipmentDetails(event.shipment)}>
                    <span>{event.date}</span>
                    <b>{event.type}</b>
                    <p>{event.shipment.id} | {event.shipment.customer || t("No customer")} | {event.shipment.pol} - {event.shipment.pod}</p>
                  </button>
                ))}
                {calendarEvents.length === 0 && <div className="emptyState"><b>{t("No calendar events")}</b><p>{t("Cut-Off, ETD, ETA, and task dates will show here.")}</p></div>}
              </div>
            )}

            {effectiveViewMode === "mobile" && (
              <div className="mobileOpsList">
                {!sortedShipments.length && <div className="emptyState">{t("No shipments found.")}</div>}
                {sortedShipments.map((shipment) => (
                  <button className="mobileOpsCard" key={shipment.id} type="button" onClick={() => openShipmentDetails(shipment)}>
                    <span>{shipment.id}</span>
                    <b>{shipment.customer || t("No customer")}</b>
                    <small>{t("Booking:")} {shipment.bookingNo || t("Not set")} / {shipment.line || t("No carrier")}</small>
                    <small>{shipment.pol} - {shipment.pod} {t("| ETA")} {shipment.eta || t("Not set")}</small>
                    <div>{renderHealth(shipment)} <span className="badge">{t(shipment.status)}</span></div>
                    <span className="paymentBadge">{t(getShipmentPaymentStatus(shipment, activeFxRate))}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

  );
}
