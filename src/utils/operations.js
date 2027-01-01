import { isShipmentCancelled } from "./shipmentStatus.js";
import { containerLabel } from "./containers.js";

export const operationStatuses = ["Pending", "In Progress", "Waiting for Reply", "Completed", "Not Applicable"];
export const operationPriorities = ["Low", "Normal", "High", "Urgent"];
export const waitingParties = ["Customer", "Shipping Line", "Agent", "Supplier", "Customs Broker", "Transport Company", "Other"];
export function compareOperationFiles(left, right) {
  return String(right.id || "").localeCompare(String(left.id || ""), undefined, { numeric: true, sensitivity: "base" });
}
export function operationFilesForMonth(shipments, month = "") {
  return shipments.filter((shipment) => !month || String(shipment.entryDate || shipment.createdAt || "").slice(0, 7) === month)
    .sort(compareOperationFiles);
}
const sea = [
  ["booking", "Booking Confirmation"], ["customer-booking", "Customer Booking Confirmation"],
  ["ready", "Cargo Readiness", "cargoReady"], ["release", "Container Release"], ["trucking", "Trucking Arrangement"],
  ["loading", "Loading Confirmation", "loading"], ["seal", "Container and Seal Numbers"],
  ["gate", "Port Gate-In", "portCutOff"], ["export-customs", "Export Customs Clearance", "customsCutOff"],
  ["vgm", "VGM Submission", "vgmCutOff"], ["si", "Shipping Instructions Submission", "siCutOff"],
  ["draft-bl", "Draft B/L Review"], ["approve-bl", "Customer B/L Approval"],
  ["departure", "Vessel Departure Confirmation", "departure"], ["release-bl", "Original B/L or Telex Release"],
  ["documents", "Shipping Documents Sent"], ["arrival", "Arrival Follow-up", "arrival"],
  ["delivery", "Delivery Confirmation"], ["close", "File Closing"],
];
const road = [
  ["booking", "Transport Booking Confirmation"], ["ready", "Cargo Readiness", "cargoReady"],
  ["driver", "Truck and Driver Details"], ["arrange-loading", "Loading Arrangement", "pickup"],
  ["loading", "Loading Confirmation", "loading"], ["cmr", "CMR Review"],
  ["export-customs", "Export Customs Clearance", "customsCutOff"], ["departure", "Truck Departure", "departure"],
  ["border", "Border Crossing Follow-up", "border"], ["arrival", "Arrival Confirmation", "arrival"],
  ["pod", "Proof of Delivery"], ["close", "File Closing"],
];
const air = [
  ["booking", "Flight Booking Confirmation"], ["ready", "Cargo Readiness", "cargoReady"],
  ["weight", "Weight and Dimensions Confirmation"], ["pickup", "Cargo Pickup", "pickup"],
  ["airport", "Airport Delivery", "airportCutOff"], ["security", "Security Screening"],
  ["export-customs", "Export Customs Clearance", "customsCutOff"], ["awb", "AWB Draft Review", "awbCutOff"],
  ["approve-awb", "AWB Approval", "awbCutOff"], ["departure", "Flight Departure Confirmation", "departure"],
  ["arrival", "Flight Arrival Confirmation", "arrival"], ["delivery", "Delivery Confirmation"], ["close", "File Closing"],
];
export const operationDeadlineFields = [
  ["cargoReady", "Cargo Ready"], ["pickup", "Pickup"], ["loading", "Loading"],
  ["portCutOff", "Port Cut-off"], ["siCutOff", "SI Cut-off"], ["vgmCutOff", "VGM Cut-off"],
  ["airportCutOff", "Airport Cargo Cut-off"], ["awbCutOff", "AWB Cut-off"], ["customsCutOff", "Customs Cut-off"],
  ["departure", "Departure / ETD"], ["border", "Border Crossing"], ["arrival", "Arrival / ETA"],
];
export function operationMode(shipment) {
  return shipment.cargoType === "Air" ? "air" : ["Road", "RoadFull"].includes(shipment.cargoType) ? "road" : "sea";
}
export function operationDay(value = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}
export function operationTime(value, offset = "+03:00") {
  if (!value) return NaN;
  const text = String(value);
  return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(text) ? text + "T23:59:59" + offset
    : /(?:Z|[+-]\d{2}:\d{2})$/.test(text) ? text : text + (text.length === 16 ? ":00" : "") + offset);
}
export function operationStatus(task) {
  return task.status === "Done" ? "Completed" : operationStatuses.includes(task.status) ? task.status : "Pending";
}
export function operationDone(task) {
  return ["Completed", "Not Applicable"].includes(operationStatus(task));
}
export function taskDeadline(shipment, task) {
  if (!task.deadlineSource || task.manualDeadline) return { value: task.dueDate || "", offset: task.timezoneOffset || "+03:00" };
  if (task.containerId) return { value: shipment.containers?.find((container) => container.id === task.containerId)?.loadingDate || "", offset: "+03:00" };
  const custom = shipment.operationDeadlines?.[task.deadlineSource];
  if (custom) return custom;
  const legacy = { portCutOff: shipment.cutOff, departure: shipment.etd, arrival: shipment.eta };
  return { value: legacy[task.deadlineSource] || "", offset: "+03:00" };
}
export function taskIndicators(shipment, task, now = Date.now()) {
  const deadline = taskDeadline(shipment, task);
  const due = operationTime(deadline.value, deadline.offset);
  const open = !isShipmentCancelled(shipment) && !operationDone(task);
  const followUp = operationTime(task.nextFollowUp, task.timezoneOffset);
  return { due, open, overdue: open && due < now, soon: open && due >= now && due <= now + 48 * 3600000,
    today: open && Number.isFinite(due) && operationDay(due) === operationDay(now),
    followUpDue: open && operationStatus(task) === "Waiting for Reply" && followUp <= now,
    missing: open && task.deadlineRequired && !Number.isFinite(due) };
}
export function operationProgress(shipment) {
  const tasks = (shipment.tasks || []).filter((task) => operationStatus(task) !== "Not Applicable");
  const completed = tasks.filter((task) => operationStatus(task) === "Completed").length;
  return { total: tasks.length, completed, percent: tasks.length ? Math.round(completed / tasks.length * 100) : 0 };
}
export function withContainerLoadingTasks(shipment, actor, now = new Date().toISOString()) {
  if (isShipmentCancelled(shipment) || !["FCL", "CrossFCL"].includes(shipment.cargoType) || !shipment.containers?.length) return shipment;
  const active = new Set(shipment.containers.map((container) => container.id));
  const tasks = (shipment.tasks || []).map((task) => task.containerId && !active.has(task.containerId) && !operationDone(task)
    ? { ...task, status: "Not Applicable", updatedAt: now, updatedBy: actor } : task);
  shipment.containers.forEach((container, index) => {
    const templateKey = `container-loading:${container.id}`;
    if (tasks.some((task) => task.templateKey === templateKey)) return;
    tasks.push({ id: "OP-" + shipment.id + "-" + templateKey, templateKey, containerId: container.id,
      title: "Loading Confirmation / " + containerLabel(container, index), taskType: "Operation", status: "Pending", priority: "High",
      deadlineSource: "containerLoading", deadlineRequired: true, dueDate: container.loadingDate || "", createdAt: now, createdBy: actor, assignedTo: actor, operation: true });
  });
  return { ...shipment, tasks };
}
export function generateOperationChecklist(shipment, actor, now = new Date().toISOString()) {
  if (isShipmentCancelled(shipment)) return shipment;
  const mode = operationMode(shipment);
  let template = [...(mode === "air" ? air : mode === "road" ? road : sea)];
  const direction = shipment.operationDirection || (["Cross", "CrossFCL"].includes(shipment.cargoType) ? "Cross Trade" : "Export");
  if (mode === "sea" && !["FCL", "CrossFCL"].includes(shipment.cargoType)) template = template.filter(([key]) => !["release", "seal", "vgm"].includes(key));
  if (["Import", "Cross Trade"].includes(direction)) {
    template.push(["import-customs", "Import Customs Clearance", "customsCutOff"]);
    if (direction === "Import") template = template.filter(([key]) => key !== "export-customs");
  }
  const tasks = [...(withContainerLoadingTasks(shipment, actor, now).tasks || [])];
  if (["FCL", "CrossFCL"].includes(shipment.cargoType) && shipment.containers?.length) {
    template = template.filter(([key]) => key !== "loading");
  }
  const keys = new Set(tasks.map((task) => task.templateKey));
  const titles = new Set(tasks.map((task) => String(task.title).trim().toLowerCase()));
  template.forEach(([key, title, source]) => {
    const templateKey = mode + ":" + key;
    if (keys.has(templateKey) || titles.has(title.toLowerCase())) return;
    tasks.push({ id: "OP-" + shipment.id + "-" + templateKey, templateKey, title, taskType: "Operation",
      status: "Pending", priority: source ? "High" : "Normal", deadlineSource: source || "", deadlineRequired: Boolean(source),
      dueDate: source ? taskDeadline(shipment, { deadlineSource: source }).value : "", createdAt: now, createdBy: actor, assignedTo: actor, operation: true });
  });
  return { ...shipment, tasks, operationDirection: direction, operationChecklistVersion: 1 };
}

export function operationReminderCandidates(shipment, now = Date.now()) {
  if (isShipmentCancelled(shipment)) return [];
  return (shipment.tasks || []).flatMap((task) => {
    const state = taskIndicators(shipment, task, now);
    if (!state.open) return [];
    const prefix = task.id + ":" + (Number.isFinite(state.due) ? state.due : "missing");
    const events = [];
    const push = (key, title) => events.push({ id: prefix + ":" + key, taskId: task.id, title, taskTitle: task.title, createdAt: new Date(now).toISOString(), read: false });
    if (state.overdue) push("overdue", "Task overdue");
    else if (state.soon) {
      if (state.due - now <= 3 * 3600000) push("3h", "Deadline within 3 hours");
      else if (state.due - now <= 24 * 3600000) push("24h", "Deadline within 24 hours");
    }
    if (state.missing) push("missing", "Required deadline missing");
    if (state.followUpDue) push("followup:" + task.nextFollowUp, "Follow-up due");
    if (task.reminderAt && operationTime(task.reminderAt, task.timezoneOffset) <= now) push("manual:" + task.reminderAt, "Task reminder");
    return events;
  });
}
