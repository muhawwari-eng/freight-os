import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { OperationCenter } from "./screens/OperationCenter";
import { generateOperationChecklist, operationReminderCandidates, operationStatus } from "./utils/operations";
import "./styles/fsc-workspace.css";

export function Preview() {
  const date = (hours) => new Date(Date.now() + hours * 3600000).toISOString();
  const [shipments, setShipments] = useState(() => [
    { id: "DEMO-SEA", bookingNo: "SEA-1260", customer: "Demo Customer A", line: "Demo Sea Carrier", cargoType: "FCL", status: "Booked", pol: "Ambarli", pod: "Jeddah", etd: date(30), eta: date(180) },
    { id: "DEMO-AIR", bookingNo: "AIR-0470", customer: "Demo Customer B", line: "Demo Airline", cargoType: "Air", status: "In Transit", pol: "Istanbul", pod: "Dubai", etd: date(-4), eta: date(6) },
    { id: "DEMO-ROAD", bookingNo: "ROAD-0090", customer: "Demo Customer A", line: "Demo Transport", cargoType: "RoadFull", status: "Loading", pol: "Gebze", pod: "Bucharest", etd: date(2), eta: date(36) },
  ].map((shipment) => {
    const generated = generateOperationChecklist(shipment, "Owner");
    generated.tasks[0] = { ...generated.tasks[0], status: "Waiting for Reply", waitingFor: "Customer", nextFollowUp: date(-2), priority: "Urgent" };
    return generated;
  }));
  const change = (id, transform) => setShipments((previous) => previous.map((shipment) => shipment.id === id ? transform(shipment) : shipment));
  return <main style={{ padding: 20, maxWidth: 1600, margin: "auto" }}>
    <p className="badge">Local Demo / No live data</p>
    <OperationCenter shipments={shipments} canEdit
      onCheckReminders={() => setShipments((previous) => previous.map((shipment) => {
        const existing = shipment.operationAlerts || [];
        const keys = new Set(existing.map((alert) => alert.id));
        return { ...shipment, operationAlerts: [...operationReminderCandidates(shipment).filter((alert) => !keys.has(alert.id)), ...existing] };
      }))}
      onReadAlert={(id, alertId) => change(id, (shipment) => ({ ...shipment, operationAlerts: (shipment.operationAlerts || []).map((alert) => alert.id === alertId ? { ...alert, read: true } : alert) }))}
      onGenerate={(id) => change(id, (shipment) => generateOperationChecklist(shipment, "Owner"))}
      onTaskSave={(id, task) => {
        change(id, (shipment) => {
          const next = { ...task, id: task.id || crypto.randomUUID(), completedAt: operationStatus(task) === "Completed" ? new Date().toISOString() : "" };
          return { ...shipment, tasks: shipment.tasks.some((item) => item.id === task.id) ? shipment.tasks.map((item) => item.id === task.id ? next : item) : [...shipment.tasks, next] };
        });
        return true;
      }}
      onShipmentSave={(id, changes) => change(id, (shipment) => ({ ...shipment, ...changes }))}
      onMove={(id, taskId, direction) => change(id, (shipment) => {
        const tasks = [...shipment.tasks]; const index = tasks.findIndex((task) => task.id === taskId); const target = index + direction;
        if (target >= 0 && target < tasks.length) [tasks[index], tasks[target]] = [tasks[target], tasks[index]];
        return { ...shipment, tasks };
      })} />
  </main>;
}

if (import.meta.env.DEV && document.getElementById("root")?.dataset.preview !== "mobile") createRoot(document.getElementById("root")).render(<React.StrictMode><Preview /></React.StrictMode>);
