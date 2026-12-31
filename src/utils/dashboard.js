import { getShipmentBillableQty, getShipmentPaymentStatus, getTasks, getTaskStatus, isFclShipment } from "./freight.js";
import { isShipmentCancelled } from "./shipmentStatus.js";

export function dashboardShipmentMetrics(shipments, rate) {
  return shipments.reduce((summary, shipment) => {
    summary.shipments++;
    if (isShipmentCancelled(shipment)) { summary.cancelled++; return summary; }
    summary.nonCancelled++;
    summary.containers += getShipmentBillableQty(shipment);
    if (isFclShipment(shipment)) summary.fcl += Number(shipment.qty || 0);
    else summary.lcl++;
    if (getShipmentPaymentStatus(shipment, rate) === "Unpaid") summary.unpaid++;
    const status = String(shipment.status || "").toLowerCase();
    if (status.includes("arrived")) summary.arrived++;
    if (status.includes("sea") || status.includes("transit")) summary.atSea++;
    return summary;
  }, { shipments: 0, nonCancelled: 0, cancelled: 0, containers: 0, fcl: 0, lcl: 0, unpaid: 0, arrived: 0, atSea: 0 });
}

export function dashboardTaskSummary(shipments) {
  const summary = { total: 0, pending: 0, done: 0, overdue: 0, dueSoon: 0 };
  shipments.filter((shipment) => !isShipmentCancelled(shipment)).forEach((shipment) => {
    getTasks(shipment).forEach((task) => {
      if (task.status === "Not Applicable") return;
      summary.total++;
      const status = getTaskStatus(task);
      if (status === "Done") summary.done++;
      else {
        summary.pending++;
        if (status === "Overdue") summary.overdue++;
        if (status === "Due Soon") summary.dueSoon++;
      }
    });
  });
  return summary;
}
