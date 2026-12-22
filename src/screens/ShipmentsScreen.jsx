import { useMemo, useState } from "react";
import { useSmallScreen } from "../utils/responsive";
import { moveShipmentColumn, normalizeShipmentColumns, shipmentColumns } from "../utils/shipmentColumns";
import { CustomerSelect, FormField, PortSelect } from "../components/freightComponents";
import { calcNetProfit, calcSalesUsd, calcTotalCostUsd, getDaysLeft, getMissingDocumentTypes, getPaymentSummary, getShipmentBillableQty, getShipmentCalendarEvents, getShipmentHealth, getShipmentLoadDescription, getShipmentPaymentStatus, getShipmentUnitLabel, money } from "../utils/freight";

function SortHeader({ label, sortKey, sortConfig, onSort }) {
  const active = sortConfig.key === sortKey;
  const direction = active ? sortConfig.direction : null;

  return (
    <th aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}>
      <button className={`sortHeader ${active ? "active" : ""}`} type="button" onClick={() => onSort(sortKey)}>
        <span>{label}</span>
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

export function ShipmentsScreen({ userId, resetShipmentFilters, query, setQuery, shipmentFilters, customers, updateShipmentFilter, suppliers, setLineFilter, ports, canSeeFinance, role, filtered, openShipmentDetails, activeFxRate, deleteShipment, bulkUpdateShipments }) {
  const [sortConfig, setSortConfig] = useState({ key: "entryDate", direction: "desc" });
  const [viewMode, setViewMode] = useState("auto");
  const smallScreen = useSmallScreen();
  const effectiveViewMode = viewMode === "auto" ? smallScreen ? "mobile" : "table" : viewMode;
  const [savedView, setSavedView] = useState("all");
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
    if (key === "health") return renderHealth(shipment);
    if (key === "cargoType") return <span className={`typeBadge ${(shipment.cargoType || "FCL").toLowerCase()}`}>{shipment.cargoType || "FCL"}</span>;
    if (key === "containers") return <>{getShipmentLoadDescription(shipment)}<br /><small>{getShipmentBillableQty(shipment)} {getShipmentUnitLabel(shipment)}</small></>;
    if (key === "vessel") return shipment.cargoType === "Air" ? "-" : shipment.vessel || "Not set";
    if (key === "route") return shipment.pol + " - " + shipment.pod;
    if (key === "status") return <span className="badge">{shipment.status}</span>;
    if (key === "paymentStatus") return <span className="paymentBadge">{getShipmentPaymentStatus(shipment, activeFxRate)}</span>;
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
    return filtered.filter((shipment) => {
      if (savedView === "all") return true;
      if (savedView === "arriving") {
        const days = getDaysLeft(shipment.eta);
        return days !== null && days >= 0 && days <= 7;
      }
      if (savedView === "unpaid") return getPaymentSummary(shipment, activeFxRate).receivableRemaining > 0.01;
      if (savedView === "negativeProfit") return calcNetProfit(shipment, activeFxRate) < 0;
      if (savedView === "missingDocs") return getMissingDocumentTypes(shipment).length > 0;
      return true;
    });
  }, [activeFxRate, filtered, savedView]);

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
        {health.score} {health.status}
      </span>
    );
  }

  return (
          <section className="panel">
            <div className="panelHead">
              <div>
                <h2>Shipment List</h2>
                <p>Search and filter all shipment records.</p>
              </div>
              <div className="actions">
                {effectiveViewMode === "table" && <button className="ghostBtn" type="button" aria-expanded={columnsOpen} aria-controls="shipment-column-settings" onClick={() => setColumnsOpen((previous) => !previous)}>Columns</button>}
                <button className="ghostBtn" onClick={resetShipmentFilters}>Clear Filters</button>
              </div>
            </div>

            {columnsOpen && effectiveViewMode === "table" && <section id="shipment-column-settings" className="shipmentColumnSettings">
              <div className="panelHead"><h3>Table Columns</h3><div className="actions">
                <button type="button" className="ghostBtn" onClick={() => saveColumns(normalizeShipmentColumns(null))}>Restore Defaults</button>
                <button type="button" className="ghostBtn" onClick={() => setColumnsOpen(false)}>Done</button>
              </div></div>
              <ol className="shipmentColumnList">
                {availableColumns.map((column, index) => <li key={column.key}>
                  <label><input type="checkbox" checked={!columnSettings.hidden.includes(column.key)} disabled={column.key === "id"} onChange={(event) => saveColumns({ ...columnSettings, hidden: event.target.checked ? columnSettings.hidden.filter((key) => key !== column.key) : [...columnSettings.hidden, column.key] })} />{column.label}</label>
                  <div className="actions">
                    <button type="button" className="ghostBtn columnMove" aria-label={"Move " + column.label + " up"} title="Move up" disabled={index === 0} onClick={() => {
                      const previousKey = availableColumns[index - 1]?.key;
                      saveColumns(moveShipmentColumn(columnSettings, column.key, columnSettings.order.indexOf(previousKey) - columnSettings.order.indexOf(column.key)));
                    }}>↑</button>
                    <button type="button" className="ghostBtn columnMove" aria-label={"Move " + column.label + " down"} title="Move down" disabled={index === availableColumns.length - 1} onClick={() => {
                      const nextKey = availableColumns[index + 1]?.key;
                      saveColumns(moveShipmentColumn(columnSettings, column.key, columnSettings.order.indexOf(nextKey) - columnSettings.order.indexOf(column.key)));
                    }}>↓</button>
                  </div>
                </li>)}
              </ol>
              {columnSaveError && <p role="alert">{columnSaveError}</p>}
            </section>}
            <details className="mobileFilterDisclosure" open={!smallScreen || undefined}><summary>Search & Filters</summary><div className="filtersGrid">
              <FormField label="Search"><input placeholder="Shipment, customer, vessel..." value={query} onChange={(e) => setQuery(e.target.value)} /></FormField>
              <FormField label="Customer"><CustomerSelect value={shipmentFilters.customer} customers={[{ id: "all", name: "all" }, ...customers]} onChange={(value) => updateShipmentFilter("customer", value)} /></FormField>
              <FormField label="Company / Line"><select value={shipmentFilters.line} onChange={(e) => { updateShipmentFilter("line", e.target.value); setLineFilter(e.target.value); }}><option value="all">All Lines</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.name}>{supplier.name}</option>)}</select></FormField>
              <FormField label="POL"><PortSelect value={shipmentFilters.pol} ports={[{ code: "all", name: "All Ports", country: "" }, ...ports]} onChange={(value) => updateShipmentFilter("pol", value)} /></FormField>
              <FormField label="POD"><PortSelect value={shipmentFilters.pod} ports={[{ code: "all", name: "All Ports", country: "" }, ...ports]} onChange={(value) => updateShipmentFilter("pod", value)} /></FormField>
              <FormField label="Entry Month"><input type="month" value={shipmentFilters.entryMonth || ""} onChange={(e) => updateShipmentFilter("entryMonth", e.target.value)} /></FormField>
              <FormField label="Status"><select value={shipmentFilters.status} onChange={(e) => updateShipmentFilter("status", e.target.value)}><option value="all">All Statuses</option><option value="Draft">Draft</option><option value="Booked">Booked</option><option value="Loading">Loading</option><option value="In Transit">In Transit</option><option value="At Sea">At Sea</option><option value="At Port">At Port</option><option value="Arrived">Arrived</option><option value="Completed">Completed</option></select></FormField>
              <FormField label="Cargo Type"><select value={shipmentFilters.cargoType} onChange={(e) => updateShipmentFilter("cargoType", e.target.value)}><option value="all">All Types</option><option value="FCL">FCL</option><option value="LCL">LCL Sea</option><option value="Air">Air Freight</option><option value="RoadFull">Road Full Truck</option><option value="Road">Road Partial</option><option value="CrossFCL">Cross FCL</option><option value="Cross">Cross Partial</option></select></FormField>
              <FormField label="Payment"><select value={shipmentFilters.paymentStatus} onChange={(e) => updateShipmentFilter("paymentStatus", e.target.value)}><option value="all">All Payments</option><option value="Unpaid">Unpaid</option><option value="Partially Paid">Partially Paid</option><option value="Fully Paid">Fully Paid</option></select></FormField>
            </div>

            </details>
            <div className="workspaceBar">
              <div className="segmented">
                {["table", "kanban", "calendar", "mobile"].map((mode) => (
                  <button key={mode} className={effectiveViewMode === mode ? "active" : ""} type="button" onClick={() => setViewMode(mode)}>{mode}</button>
                ))}
              </div>
              <div className="savedViews">
                {savedViews.map(([key, label]) => (
                  <button key={key} className={savedView === key ? "active" : ""} type="button" onClick={() => setSavedView(key)}>{label}</button>
                ))}
              </div>
              {role === "admin" && selectedIds.length > 0 && (
                <div className="bulkActions">
                  <select value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value)}>
                    {kanbanStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                  <button className="saveBtn" type="button" onClick={() => { bulkUpdateShipments(selectedIds, { status: bulkStatus }); setSelectedIds([]); }}>Update {selectedIds.length}</button>
                </div>
              )}
            </div>

            {effectiveViewMode === "table" && <div className="tableWrap">
              <table>
                <thead><tr>
                  {role === "admin" && <th>Select</th>}
                  {visibleColumns.map((column) => column.key === "health"
                    ? <th key={column.key}>{column.label}</th>
                    : <SortHeader key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig} onSort={sortBy} />)}
                  {role === "admin" && <th>Action</th>}
                </tr></thead>
                <tbody>
                  {sortedShipments.map((shipment) => <tr key={shipment.id} onClick={() => openShipmentDetails(shipment)}>
                    {role === "admin" && <td onClick={(event) => event.stopPropagation()}><input aria-label={"Select " + shipment.id} type="checkbox" checked={selectedIds.includes(shipment.id)} onChange={(event) => toggleSelected(shipment.id, event.target.checked)} /></td>}
                    {visibleColumns.map((column) => <td key={column.key}>{renderColumn(shipment, column.key)}</td>)}
                    {role === "admin" && <td><button className="dangerBtn" onClick={(event) => { event.stopPropagation(); deleteShipment(shipment.id); }}>Delete</button></td>}
                  </tr>)}
                  {!sortedShipments.length && <tr><td colSpan={visibleColumns.length + (role === "admin" ? 2 : 0)}>No shipments found.</td></tr>}
                </tbody>
              </table>
            </div>}

            {effectiveViewMode === "kanban" && (
              <div className="kanbanBoard">
                {kanbanStatuses.map((status) => (
                  <div className="kanbanColumn" key={status}>
                    <h3>{status} <span>{sortedShipments.filter((shipment) => shipment.status === status).length}</span></h3>
                    {sortedShipments.filter((shipment) => shipment.status === status).map((shipment) => (
                      <button className="kanbanCard" key={shipment.id} type="button" onClick={() => openShipmentDetails(shipment)}>
                        <b>{shipment.id}</b>
                        <span>{shipment.customer || "No customer"}</span>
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
                    <p>{event.shipment.id} | {event.shipment.customer || "No customer"} | {event.shipment.pol} - {event.shipment.pod}</p>
                  </button>
                ))}
                {calendarEvents.length === 0 && <div className="emptyState"><b>No calendar events</b><p>Cut-Off, ETD, ETA, and task dates will show here.</p></div>}
              </div>
            )}

            {effectiveViewMode === "mobile" && (
              <div className="mobileOpsList">
                {!sortedShipments.length && <div className="emptyState">No shipments found.</div>}
                {sortedShipments.map((shipment) => (
                  <button className="mobileOpsCard" key={shipment.id} type="button" onClick={() => openShipmentDetails(shipment)}>
                    <span>{shipment.id}</span>
                    <b>{shipment.customer || "No customer"}</b>
                    <small>Booking: {shipment.bookingNo || "Not set"} / {shipment.line || "No carrier"}</small>
                    <small>{shipment.pol} - {shipment.pod} | ETA {shipment.eta || "Not set"}</small>
                    <div>{renderHealth(shipment)} <span className="badge">{shipment.status}</span></div>
                    <span className="paymentBadge">{getShipmentPaymentStatus(shipment, activeFxRate)}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

  );
}
