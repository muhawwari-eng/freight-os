import { t } from "../i18n/index.js";
import { Card, FormField } from "../components/freightComponents";

export function TasksScreen({ canEditOperation, checkAndSendReminders, reminderRunning, taskFilter, setTaskFilter, taskDashboard, addTaskToShipment, taskForm, updateTask, shipments, selectedTaskShipment, notifications, clearNotifications, allTasks, toggleTaskStatus, role, deleteTask }) {
  return (
          <section className="panel">
            <div className="panelHead">
              <div>
                <h2>{t("Tasks / Reminders")}</h2>
                <p>{t("Track shipment follow-ups, cut-off reminders, loading reminders, and daily operation tasks.")}</p>
              </div>
              <div className="actions">
                {canEditOperation && <button className="ghostBtn" onClick={() => checkAndSendReminders("manual")} disabled={reminderRunning}>{reminderRunning ? t("Sending...") : t("Check & Send Email Reminders")}</button>}
                <select value={taskFilter} onChange={(e) => setTaskFilter(e.target.value)}>
                  <option value="open">{t("Open Tasks")}</option>
                  <option value="dueSoon">{t("Due Soon")}</option>
                  <option value="overdue">{t("Overdue")}</option>
                  <option value="done">{t("Done")}</option>
                  <option value="all">{t("All Tasks")}</option>
                </select>
              </div>
            </div>

            <section className="stats">
              <Card icon="📌" title={t("Total Tasks")} value={taskDashboard.total} />
              <Card icon="⏳" title={t("Pending")} value={taskDashboard.pending} />
              <Card icon="⚠️" title={t("Due Soon")} value={taskDashboard.dueSoon} />
              <Card icon="🚨" title={t("Overdue")} value={taskDashboard.overdue} />
              <Card icon="✅" title={t("Done")} value={taskDashboard.done} />
            </section>

            {canEditOperation && (
              <form onSubmit={addTaskToShipment} className="editBox">
                <div className="formGrid">
                  <FormField label={t("Shipment")}><select value={taskForm.shipmentId} onChange={(e) => updateTask("shipmentId", e.target.value)}><option value="">{t("Select Shipment")}</option>{shipments.map((s) => <option key={s.id} value={s.id}>{s.id} - {s.customer}</option>)}</select></FormField>
                  <FormField label={t("Customer")}><input value={selectedTaskShipment?.customer || ""} readOnly placeholder={t("Auto-filled from shipment")} /></FormField>
                  <FormField label={t("Booking No")}><input value={selectedTaskShipment?.bookingNo || ""} readOnly placeholder={t("Auto-filled from shipment")} /></FormField>
                  <FormField label={t("Route")}><input value={selectedTaskShipment ? `${selectedTaskShipment.pol || ""} → ${selectedTaskShipment.pod || ""}` : ""} readOnly placeholder={t("Auto-filled from shipment")} /></FormField>
                  <FormField label={t("Task Type")}><select value={taskForm.taskType} onChange={(e) => updateTask("taskType", e.target.value)}><option value="General">{t("General")}</option><option value="Cut-Off">{t("Cut-Off")}</option><option value="ETD">{t("ETD / Departure")}</option><option value="ETA">{t("ETA / Arrival")}</option><option value="Documents">{t("Documents")}</option><option value="Payment">{t("Payment")}</option><option value="Customer Follow-up">{t("Customer Follow-up")}</option></select></FormField>
                  <FormField label={t("Task Title")}><input value={taskForm.title} onChange={(e) => updateTask("title", e.target.value)} placeholder={t("Auto-filled after selecting shipment/type")} /></FormField>
                  <FormField label={t("Due Date")}><input type="date" value={taskForm.dueDate} onChange={(e) => updateTask("dueDate", e.target.value)} /></FormField>
                  <FormField label={t("Priority")}><select value={taskForm.priority} onChange={(e) => updateTask("priority", e.target.value)}><option value="Low">{t("Low")}</option><option value="Normal">{t("Normal")}</option><option value="High">{t("High")}</option><option value="Urgent">{t("Urgent")}</option></select></FormField>
                  <FormField label={t("Note")}><input value={taskForm.note} onChange={(e) => updateTask("note", e.target.value)} placeholder={t("Optional note")} /></FormField>
                </div>
                <div className="actions mt"><button className="saveBtn" type="submit">{t("Add Task")}</button></div>
              </form>
            )}

            {notifications.length > 0 && (
              <div className="editBox mt">
                <div className="panelHead">
                  <div>
                    <h3>{t("🔔 Reminder Notifications")}</h3>
                    <p>{t("Latest email reminder results.")}</p>
                  </div>
                  <button className="ghostBtn" onClick={clearNotifications}>{t("Clear")}</button>
                </div>
                <div className="stackList">
                  {notifications.slice(0, 6).map((item) => (
                    <div className="miniCard" key={item.id}>
                      <b>{item.type === "error" ? "🚨" : item.type === "warning" ? "⚠️" : item.type === "success" ? "✅" : "ℹ️"} {item.title}</b>
                      <p>{item.message}</p>
                      <small>{new Date(item.createdAt).toLocaleString()}</small>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="tableWrap mt">
              <table>
                <thead><tr><th>{t("Due Date")}</th><th>{t("Task")}</th><th>{t("Shipment")}</th><th>{t("Customer")}</th><th>{t("Booking")}</th><th>{t("Route")}</th><th>{t("Priority")}</th><th>{t("Status")}</th><th>{t("Actions")}</th></tr></thead>
                <tbody>
                  {allTasks.map((task) => (
                    <tr key={task.id}>
                      <td>{task.dueDate || t("No date")}</td>
                      <td><b>{task.title}</b><br /><span className="smallText">{task.taskType || t("General")}{task.note ? ` • ${task.note}` : ""}</span></td>
                      <td>{task.shipmentId}</td>
                      <td>{task.shipmentCustomer}</td>
                      <td>{task.bookingNo || t("Not set")}</td>
                      <td>{task.route}</td>
                      <td>{t(task.priority || t("Normal"))}</td>
                      <td><span className="badge">{task.taskStatus}</span></td>
                      <td><div className="actions">{canEditOperation && <button className="saveBtn" onClick={() => toggleTaskStatus(task.shipmentId, task.id)}>{task.status === "Done" ? t("Pending") : t("Done")}</button>}{role === "admin" && <button className="dangerBtn" onClick={() => deleteTask(task.shipmentId, task.id)}>{t("Delete")}</button>}</div></td>
                    </tr>
                  ))}
                  {allTasks.length === 0 && <tr><td colSpan="9">{t("No tasks found.")}</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

  );
}
