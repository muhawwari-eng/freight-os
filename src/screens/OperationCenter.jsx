import { t, formatDateTime } from "../i18n/index.js";
import { isShipmentCancelled } from "../utils/shipmentStatus";
import { useEffect, useRef, useState } from "react";
import { useSmallScreen } from "../utils/responsive";
import { FormField } from "../components/freightComponents";
import { compareOperationFiles, operationFilesForMonth, operationDay, operationDeadlineFields, operationDone, operationPriorities, operationProgress, operationStatus, operationStatuses, taskDeadline, taskIndicators, waitingParties } from "../utils/operations";

function TaskEditor({ shipment, task, onSave, onClose }) {
  const [draft, setDraft] = useState(() => ({ ...task, status: operationStatus(task), dueDate: taskDeadline(shipment, task).value, timezoneOffset: taskDeadline(shipment, task).offset || "+03:00" }));
  const update = (field, value) => setDraft((previous) => ({ ...previous, [field]: value }));
  return <div className="operationOverlay"><form className="operationDialog" onSubmit={(event) => { event.preventDefault(); if (onSave(shipment.id, draft)) onClose(); }}>
    <div className="panelHead"><h3>{task.id ? t("Edit Operation Task") : t("New Operation Task")}</h3><button type="button" className="ghostBtn" onClick={onClose}>{t("Close")}</button></div>
    <div className="formGrid mt">
      <FormField label={t("Title")}><input required value={draft.title || ""} onChange={(event) => update("title", event.target.value)} /></FormField>
      <FormField label={t("Status")}><select value={draft.status} onChange={(event) => update("status", event.target.value)}>{operationStatuses.map((status) => <option key={status} value={status}>{t(status)}</option>)}</select></FormField>
      <FormField label={t("Priority")}><select value={draft.priority || "Normal"} onChange={(event) => update("priority", event.target.value)}>{operationPriorities.map((priority) => <option key={priority} value={priority}>{t(priority)}</option>)}</select></FormField>
      <FormField label={t("Assigned To")}><input value={draft.assignedTo || ""} onChange={(event) => update("assignedTo", event.target.value)} /></FormField>
      <FormField label={t("Due Date / Time")}><input type="datetime-local" value={draft.dueDate?.length === 10 ? draft.dueDate + "T23:59" : (draft.dueDate || "").slice(0,16)} onChange={(event) => { update("dueDate", event.target.value); update("manualDeadline", true); }} /></FormField>
      <FormField label={t("Timezone")}><select value={draft.timezoneOffset} onChange={(event) => { update("timezoneOffset", event.target.value); update("manualDeadline", true); }}>{["+03:00", "+00:00", "+01:00", "+02:00", "+04:00", "+05:00", "+08:00", "-05:00"].map((offset) => <option key={offset} value={offset}>{t("UTC")}{t(offset)}</option>)}</select></FormField>
      <FormField label={t("Deadline Required")}><input type="checkbox" checked={Boolean(draft.deadlineRequired)} onChange={(event) => update("deadlineRequired", event.target.checked)} /></FormField>
      <FormField label={t("Description")}><input value={draft.description || ""} onChange={(event) => update("description", event.target.value)} /></FormField>
      <FormField label={t("Waiting For")}><select value={draft.waitingFor || ""} onChange={(event) => update("waitingFor", event.target.value)}><option value="">{t("Not waiting")}</option>{waitingParties.map((party) => <option key={party} value={party}>{t(party)}</option>)}</select></FormField>
      <FormField label={t("Contact Person")}><input value={draft.contactPerson || ""} onChange={(event) => update("contactPerson", event.target.value)} /></FormField>
      <FormField label={t("Subject")}><input value={draft.subject || ""} onChange={(event) => update("subject", event.target.value)} /></FormField>
      <FormField label={t("Last Contact")}><input type="datetime-local" value={draft.lastFollowUp || ""} onChange={(event) => update("lastFollowUp", event.target.value)} /></FormField>
      <FormField label={t("Next Follow-up")}><input type="datetime-local" value={draft.nextFollowUp || ""} onChange={(event) => update("nextFollowUp", event.target.value)} /></FormField>
      <FormField label={t("Reminder Time")}><input type="datetime-local" value={draft.reminderAt || ""} onChange={(event) => update("reminderAt", event.target.value)} /></FormField>
      <FormField label={t("Notes")}><textarea value={draft.note || ""} onChange={(event) => update("note", event.target.value)} /></FormField>
      <FormField label={t("Related Document")}><select value={draft.documentId || ""} onChange={(event) => update("documentId", event.target.value)}><option value="">{t("None")}</option>{(shipment.documents || []).map((document) => <option key={document.id} value={document.id}>{document.name}</option>)}</select></FormField>
    </div>
    <div className="actions mt"><button className="saveBtn">{t("Save Task")}</button>{task.deadlineSource && <button type="button" className="ghostBtn" onClick={() => { const source = taskDeadline(shipment, { ...task, manualDeadline: false }); setDraft((previous) => ({ ...previous, manualDeadline: false, dueDate: source.value, timezoneOffset: source.offset })); }}>{t("Use Shipment Deadline")}</button>}</div>
  </form></div>;
}

function DeadlineEditor({ shipment, onSave, onClose }) {
  const [direction, setDirection] = useState(shipment.operationDirection || "Export");
  const [deadlines, setDeadlines] = useState(shipment.operationDeadlines || {});
  return <div className="operationOverlay"><form className="operationDialog" onSubmit={(event) => {
    event.preventDefault();
    const protectedChange = Object.entries(shipment.operationDeadlines || {}).some(([key, value]) => value.confirmed && JSON.stringify(value) !== JSON.stringify(deadlines[key]));
    if (protectedChange && !confirm(t("Change confirmed carrier deadlines? Manually overridden task deadlines will stay unchanged."))) return;
    onSave(shipment.id, { operationDirection: direction, operationDeadlines: deadlines }); onClose();
  }}>
    <div className="panelHead"><h3>{t("Operation Deadlines")}</h3><button type="button" className="ghostBtn" onClick={onClose}>{t("Close")}</button></div>
    <FormField label={t("Operation")}><select value={direction} onChange={(event) => setDirection(event.target.value)}>{["Export", "Import", "Cross Trade"].map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></FormField>
    <div className="operationDeadlineGrid mt">{operationDeadlineFields.map(([key, label]) => <div key={key}>
      <FormField label={label}><input type="datetime-local" value={deadlines[key]?.value || ""} onChange={(event) => setDeadlines((previous) => ({ ...previous, [key]: { ...previous[key], value: event.target.value, offset: previous[key]?.offset || "+03:00" } }))} /></FormField>
      <select aria-label={label + " timezone"} value={deadlines[key]?.offset || "+03:00"} onChange={(event) => setDeadlines((previous) => ({ ...previous, [key]: { ...previous[key], offset: event.target.value } }))}>{["+03:00", "+00:00", "+01:00", "+02:00", "+04:00", "+05:00", "+08:00", "-05:00"].map((offset) => <option key={offset} value={offset}>{t("UTC")}{t(offset)}</option>)}</select>
      <label><input type="checkbox" checked={Boolean(deadlines[key]?.confirmed)} onChange={(event) => setDeadlines((previous) => ({ ...previous, [key]: { ...previous[key], confirmed: event.target.checked } }))} /> {t("Carrier confirmed")}</label>
    </div>)}</div>
    <button className="saveBtn mt">{t("Save Deadlines")}</button>
  </form></div>;
}

export function OperationCenter({ shipments, canEdit, onTaskSave, onGenerate, onShipmentSave, onMove, onOpenShipment, onCheckReminders, onReadAlert, single = false }) {
  const smallScreen = useSmallScreen();
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer); }, []);
  const reminderCheck = useRef(onCheckReminders);
  useEffect(() => { reminderCheck.current = onCheckReminders; }, [onCheckReminders]);
  useEffect(() => {
    if (!canEdit) return;
    const timer = setInterval(() => reminderCheck.current?.(), 60000);
    return () => clearInterval(timer);
  }, [canEdit]);
  const [view, setView] = useState("active");
  const [month, setMonth] = useState("");
  const scopedShipments = operationFilesForMonth(shipments, single ? "" : month);
  const [filters, setFilters] = useState({ query: "", customer: "", type: "", supplier: "", origin: "", destination: "", status: "", priority: "", assigned: "", from: "", to: "" });
  const [fileId, setFileId] = useState("");
  const [editing, setEditing] = useState(null);
  const [deadlineFile, setDeadlineFile] = useState(null);
  const updateFilter = (field, value) => setFilters((previous) => ({ ...previous, [field]: value }));
  const current = single ? scopedShipments[0] : scopedShipments.find((shipment) => shipment.id === fileId);
  const rows = scopedShipments.filter((shipment) => single || !isShipmentCancelled(shipment)).flatMap((shipment) => (shipment.tasks || []).map((task) => ({ shipment, task, ...taskIndicators(shipment, task, now) })));
  const alerts = scopedShipments.filter((shipment) => !isShipmentCancelled(shipment)).flatMap((shipment) => (shipment.operationAlerts || []).filter((alert) => !alert.read && (shipment.tasks || []).some((task) => task.id === alert.taskId && !operationDone(task))).map((alert) => ({ ...alert, shipment })));
  const active = scopedShipments.filter((shipment) => !["Completed", "Cancelled"].includes(shipment.status) && !shipment.operationClosed);
  const missingFiles = new Set(rows.filter((row) => row.missing).map((row) => row.shipment.id));
  const completedToday = (row) => operationStatus(row.task) === "Completed" && row.task.completedAt && operationDay(row.task.completedAt) === operationDay(now);
  const matchesView = (row) => view === "all" || (view === "active" && row.open && active.some((shipment) => shipment.id === row.shipment.id))
    || (view === "today" && row.today) || (view === "urgent" && row.open && row.task.priority === "Urgent")
    || (view === "overdue" && row.overdue) || (view === "waiting" && row.open && operationStatus(row.task) === "Waiting for Reply")
    || (view === "soon" && row.soon) || (view === "completed" && completedToday(row)) || (view === "missing" && row.missing);
  const filtered = rows.filter((row) => {
    const { shipment, task } = row;
    const text = [shipment.id, shipment.bookingNo, shipment.customer, task.title, task.note, task.subject].join(" ").toLowerCase();
    return matchesView(row) && (!current || shipment.id === current.id) && text.includes(filters.query.toLowerCase())
      && (!filters.customer || shipment.customer === filters.customer) && (!filters.type || shipment.cargoType === filters.type)
      && (!filters.supplier || shipment.line === filters.supplier) && (!filters.origin || shipment.pol === filters.origin)
      && (!filters.destination || shipment.pod === filters.destination) && (!filters.status || operationStatus(task) === filters.status)
      && (!filters.priority || task.priority === filters.priority) && (!filters.assigned || task.assignedTo === filters.assigned)
      && (!filters.from || (Number.isFinite(row.due) && operationDay(row.due) >= filters.from))
      && (!filters.to || (Number.isFinite(row.due) && operationDay(row.due) <= filters.to));
  }).sort((a, b) => compareOperationFiles(a.shipment, b.shipment)
    || Number(b.overdue || b.followUpDue) - Number(a.overdue || a.followUpDue)
    || operationPriorities.indexOf(b.task.priority) - operationPriorities.indexOf(a.task.priority)
    || (Number.isFinite(a.due) ? a.due : Infinity) - (Number.isFinite(b.due) ? b.due : Infinity));
  const metrics = [["active", "Active Bookings", active.length], ["today", "Today's Tasks", rows.filter((row) => row.today).length],
    ["urgent", "Urgent Tasks", rows.filter((row) => row.open && row.task.priority === "Urgent").length],
    ["overdue", "Overdue Tasks", rows.filter((row) => row.overdue).length],
    ["waiting", "Waiting for Reply", rows.filter((row) => row.open && operationStatus(row.task) === "Waiting for Reply").length],
    ["soon", "Due Within 48 Hours", rows.filter((row) => row.soon).length],
    ["completed", "Completed Today", rows.filter(completedToday).length], ["missing", "Missing Deadlines", missingFiles.size]];
  const options = (values) => [...new Set(values.filter(Boolean))].sort();
  const taskChange = (row, change) => onTaskSave(row.shipment.id, { ...row.task, ...change });
  return <section className={single ? "operationCenter" : "panel operationCenter"}>
    <div className="panelHead"><h2>{single ? t("Shipment Operation") : t("Operation Center")}</h2><div className="actions"><span className="badge">{t("Europe/Istanbul")}</span>{canEdit && <button type="button" className="ghostBtn" onClick={onCheckReminders}>{t("Check Reminders (")}{alerts.length})</button>}</div></div>
    {alerts.length > 0 && <details><summary>{t("Unread Operation Reminders (")}{alerts.length})</summary>{alerts.map((alert) => <div className="transportLine" key={alert.shipment.id + alert.id}><button type="button" className="linkBtn" onClick={() => { setFileId(alert.shipment.id); setView("all"); }}>{alert.shipment.bookingNo || alert.shipment.id} / {alert.title} / {alert.taskTitle}</button>{canEdit && <button className="ghostBtn" type="button" onClick={() => onReadAlert(alert.shipment.id, alert.id)}>{t("Mark Read")}</button>}</div>)}</details>}
    <div className="operationMetrics">{metrics.map(([key, label, count]) => <button type="button" key={key} aria-pressed={view === key} className={view === key ? "active" : ""} onClick={() => { setView(key); if (!single) setFileId(""); }}><span>{t(label)}</span><b>{count}</b></button>)}</div>
    <details className="mobileFilterDisclosure" open={!smallScreen || undefined}><summary>{t("Search & Filters")}</summary><div className="operationToolbar">
      {!single && <FormField label={t("Shipment Entry Month")}><input type="month" value={month} onChange={(event) => { setMonth(event.target.value); setFileId(""); }} /></FormField>}
      <FormField label={t("Search / Booking")}><input value={filters.query} onChange={(event) => updateFilter("query", event.target.value)} /></FormField>
      {[["customer", "Customer", options(scopedShipments.map((shipment) => shipment.customer))], ["type", "Transport", options(scopedShipments.map((shipment) => shipment.cargoType))], ["supplier", "Line / Supplier", options(scopedShipments.map((shipment) => shipment.line))], ["origin", "Origin", options(scopedShipments.map((shipment) => shipment.pol))], ["destination", "Destination", options(scopedShipments.map((shipment) => shipment.pod))], ["status", "Task Status", operationStatuses], ["priority", "Priority", operationPriorities], ["assigned", "Assigned To", options(rows.map((row) => row.task.assignedTo))]].map(([key, label, values]) => <FormField key={key} label={label}><select value={filters[key]} onChange={(event) => updateFilter(key, event.target.value)}><option value="">{t("All")}</option>{values.map((value) => <option key={value} value={value}>{["status", "priority", "type"].includes(key) ? t(value) : value}</option>)}</select></FormField>)}
      <FormField label={t("From")}><input type="date" value={filters.from} onChange={(event) => updateFilter("from", event.target.value)} /></FormField><FormField label={t("To")}><input type="date" value={filters.to} onChange={(event) => updateFilter("to", event.target.value)} /></FormField>
      <button className="ghostBtn" type="button" onClick={() => { setFilters(Object.fromEntries(Object.keys(filters).map((key) => [key, ""]))); setView("all"); setMonth(""); setFileId(""); }}>{t("Clear / All Tasks")}</button>
    </div>
    </details>
    <div className="operationFileBar">
      {!single && <FormField label={t("Shipment File")}><select value={fileId} onChange={(event) => { setFileId(event.target.value); setView("all"); }}><option value="">{t("All Files")}</option>{scopedShipments.map((shipment) => <option key={shipment.id} value={shipment.id}>{shipment.id} / {shipment.bookingNo || "-"} / {shipment.customer}</option>)}</select></FormField>}
      {current && <><b>{current.id} / {operationProgress(current).percent}%</b><progress max="100" value={operationProgress(current).percent} />
        {canEdit && !isShipmentCancelled(current) && <div className="actions"><button type="button" className="ghostBtn" onClick={() => { if (confirm(t("Generate missing checklist tasks for this file? Existing tasks will stay unchanged."))) onGenerate(current.id); }}>{t("Generate Checklist")}</button><button type="button" className="ghostBtn" onClick={() => setEditing({ shipment: current, task: { status: "Pending", priority: "Normal" } })}>{t("Add Task")}</button><button type="button" className="ghostBtn" onClick={() => setDeadlineFile(current)}>{t("Deadlines")}</button><button type="button" className="ghostBtn" onClick={() => {
          if (!current.operationClosed && (current.tasks || []).some((task) => !operationDone(task)) && !confirm(t("This file has incomplete tasks. Close operation anyway?"))) return;
          onShipmentSave(current.id, { operationClosed: !current.operationClosed });
        }}>{current.operationClosed ? t("Reopen Operation") : t("Close Operation")}</button></div>}
      </>}
    </div>
    {!current && <details open={view === "active" || view === "missing"}><summary>{t("Booking Operations (")}{active.length})</summary><div className="tableWrap"><table>
      <thead><tr><th>{t("File / Booking")}</th><th>{t("Customer")}</th><th>{t("Progress")}</th><th>{t("Next Action")}</th><th>{t("Deadlines")}</th></tr></thead>
      <tbody>{active.filter((shipment) => (view !== "missing" || missingFiles.has(shipment.id)) && (!filters.customer || shipment.customer === filters.customer)).map((shipment) => {
        const progress = operationProgress(shipment);
        const next = rows.find((row) => row.shipment.id === shipment.id && row.open);
        return <tr key={shipment.id}><td><button type="button" className="linkBtn" onClick={() => { setFileId(shipment.id); setView("all"); }}>{shipment.id} / {shipment.bookingNo || "-"}</button></td><td>{shipment.customer}</td><td><progress max="100" value={progress.percent} /> {progress.percent}%</td><td>{next?.task.title || (progress.total ? t("All tasks completed") : t("Checklist not generated"))}</td><td>{rows.filter((row) => row.shipment.id === shipment.id && row.missing).length} {t("missing")}</td></tr>;
      })}</tbody>
    </table></div></details>}
    <div className="tableWrap"><table className="operationTable mobileRecordTable"><thead><tr>{["Task", "File / Booking", "Customer / Route", "Deadline", "Priority", "Status", "Follow-up", "Actions"].map((label) => <th key={label}>{t(label)}</th>)}</tr></thead><tbody>
      {filtered.map((row) => <tr key={row.shipment.id + row.task.id} className={row.overdue ? "operationOverdue" : row.soon ? "operationSoon" : ""}>
        <td data-label={t("Task")} data-field="task"><b>{t(row.task.title)}</b>{row.task.note && <small>{row.task.note}</small>}{row.missing && <small className="operationWarning">{t("Deadline required")}</small>}</td>
        <td data-label={t("File / Booking")} data-field="file-booking"><button className="linkBtn" type="button" onClick={() => onOpenShipment?.(row.shipment)}>{row.shipment.id}</button><small>{row.shipment.bookingNo}</small></td>
        <td data-label={t("Customer / Route")} data-field="customer-route">{row.shipment.customer}<small>{row.shipment.pol} - {row.shipment.pod}</small></td>
        <td data-label={t("Deadline")} data-field="deadline">{Number.isFinite(row.due) ? formatDateTime(row.due) : t("No deadline")}{row.overdue && <small className="operationWarning">{t("Overdue")}</small>}</td>
        <td data-label={t("Priority")} data-field="priority">{t(row.task.priority || t("Normal"))}</td><td data-label={t("Status")} data-field="status"><span className={"operationStatus status" + operationStatus(row.task).replaceAll(" ", "")}>{t(operationStatus(row.task))}</span></td>
        <td data-label={t("Follow-up")} data-field="follow-up">{t(row.task.waitingFor || "-")}<small>{row.task.nextFollowUp || ""}</small>{row.followUpDue && <small className="operationWarning">{t("Follow up now")}</small>}</td>
        <td data-label={t("Action")} data-field="action">{canEdit && !isShipmentCancelled(row.shipment) && <div className="operationTaskActions">
          <button type="button" className="ghostBtn" onClick={() => setEditing(row)}>{t("Edit / Note")}</button>
          {!operationDone(row.task) && <button type="button" className="saveBtn" onClick={() => taskChange(row, { status: "Completed" })}>{t("Complete")}</button>}
          {operationStatus(row.task) === "Waiting for Reply" && <button type="button" className="ghostBtn" onClick={() => taskChange(row, { status: "In Progress", waitingFor: "", nextFollowUp: "" })}>{t("Reply Received")}</button>}
          {["up", "down"].map((direction) => <button type="button" className="ghostBtn" key={direction} title={"Move " + direction} aria-label={"Move " + row.task.title + " " + direction} onClick={() => onMove(row.shipment.id, row.task.id, direction === "up" ? -1 : 1)}>{direction === "up" ? "↑" : "↓"}</button>)}
        </div>}</td>
      </tr>)}
      {!filtered.length && <tr><td colSpan="8">{t("No tasks match. Select a shipment file to generate its checklist or add a task.")}</td></tr>}
    </tbody></table></div>
    {current && <section><h3>{t("Operation Activity")}</h3>{(current.timeline || []).filter((event) => event.type === "Operation").slice(0, 12).map((event) => <p key={event.id}><b>{event.title}</b> / {event.user} / {new Date(event.date).toLocaleString("en-GB", { timeZone: "Europe/Istanbul" })}<small>{event.note}</small></p>)}</section>}
    {editing && canEdit && <TaskEditor key={editing.shipment.id + (editing.task.id || "new")} shipment={shipments.find((shipment) => shipment.id === editing.shipment.id) || editing.shipment} task={editing.task} onSave={onTaskSave} onClose={() => setEditing(null)} />}
    {deadlineFile && canEdit && <DeadlineEditor shipment={deadlineFile} onSave={onShipmentSave} onClose={() => setDeadlineFile(null)} />}
  </section>;
}
