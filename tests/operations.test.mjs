import test from "node:test";
import assert from "node:assert/strict";
import { operationFilesForMonth } from "../src/utils/operations.js";

test("month filter uses shipment entry month and numeric file order without mutating originals", () => {
  const files = [{ id: "SHP-2026-9", entryDate: "2026-02-01" }, { id: "SHP-2026-100", entryDate: "2026-01-02" }, { id: "SHP-2026-10", createdAt: "2026-02-03T08:00:00Z" }, { id: "SHP-2027-001", entryDate: "2027-02-01" }];
  assert.deepEqual(operationFilesForMonth(files, "2026-02").map((file) => file.id), ["SHP-2026-10", "SHP-2026-9"]);
  assert.deepEqual(operationFilesForMonth(files).map((file) => file.id), ["SHP-2027-001", "SHP-2026-100", "SHP-2026-10", "SHP-2026-9"]);
  assert.equal(files[0].id, "SHP-2026-9");
  assert.equal(operationFilesForMonth(files, "2025-01").length, 0);
});
import { generateOperationChecklist, operationDone, operationProgress, operationReminderCandidates, operationTime, taskDeadline, taskIndicators } from "../src/utils/operations.js";

test("sea, road and air checklists are distinct and idempotent, preserving finance and legacy tasks", () => {
  for (const [cargoType, title] of [["FCL", "VGM Submission"], ["RoadFull", "CMR Review"], ["Air", "AWB Approval"]]) {
    const original = { id: cargoType, cargoType, tasks: [{ id: "legacy", title: "Existing Task" }], financialInvoices: [{ amount: 250 }], payments: [{ amount: 100 }] };
    const generated = generateOperationChecklist(original, "owner", "2026-12-03T10:00:00Z");
    assert.ok(generated.tasks.some((task) => task.title === title));
    assert.deepEqual(generateOperationChecklist(generated, "owner").tasks, generated.tasks);
    assert.deepEqual(generated.financialInvoices, original.financialInvoices);
    assert.deepEqual(generated.payments, original.payments);
    assert.equal(original.tasks.length, 1);
  }
  assert.ok(!generateOperationChecklist({ id: "lcl", cargoType: "LCL" }, "owner").tasks.some((task) => task.title === "VGM Submission"));
  const imports = generateOperationChecklist({ id: "imp", cargoType: "Air", operationDirection: "Import" }, "owner");
  assert.ok(imports.tasks.some((task) => task.title === "Import Customs Clearance"));
  assert.ok(!imports.tasks.some((task) => task.title === "Export Customs Clearance"));
  const cross = generateOperationChecklist({ id: "cross", cargoType: "CrossFCL" }, "owner");
  assert.ok(cross.tasks.some((task) => task.title === "VGM Submission"));
  assert.ok(cross.tasks.some((task) => task.title === "Import Customs Clearance"));
});

test("progress excludes non applicable tasks and understands legacy Done", () => {
  assert.deepEqual(operationProgress({ tasks: [{ status: "Done" }, { status: "Completed" }, { status: "Pending" }, { status: "Not Applicable" }] }), { total: 3, completed: 2, percent: 67 });
  assert.ok(operationDone({ status: "Not Applicable" }));
});

test("Istanbul deadlines, carrier offsets and manual overrides", () => {
  assert.equal(operationTime("2026-12-03T10:00"), Date.parse("2026-12-03T07:00:00Z"));
  assert.equal(operationTime("2026-12-03T10:00:00", "+01:00"), Date.parse("2026-12-03T09:00:00Z"));
  assert.equal(operationTime("2026-12-03"), Date.parse("2026-12-03T20:59:59Z"));
  const task = { deadlineSource: "departure" };
  assert.equal(taskDeadline({ etd: "2026-12-04" }, task).value, "2026-12-04");
  assert.equal(taskDeadline({ etd: "2026-12-05" }, task).value, "2026-12-05");
  const override = { ...task, manualDeadline: true, dueDate: "2026-12-06T10:00" };
  assert.equal(taskDeadline({ etd: "2026-12-07" }, override).value, override.dueDate);
  const confirmed = { operationDeadlines: { departure: { value: "2026-12-09T10:00", confirmed: true } }, etd: "2026-12-10" };
  assert.equal(taskDeadline(confirmed, task).value, "2026-12-09T10:00");
});

test("overdue is derived, undated required tasks remain visible, closed tasks do not alert", () => {
  const now = Date.parse("2026-12-03T10:00:00Z");
  const task = { id: "t", status: "Waiting for Reply", dueDate: "2026-12-03T11:00", nextFollowUp: "2026-12-03T12:00" };
  assert.equal(taskIndicators({}, task, now).overdue, true);
  assert.equal(taskIndicators({}, task, now).followUpDue, true);
  assert.equal(task.status, "Waiting for Reply");
  assert.equal(taskIndicators({}, { deadlineRequired: true }, now).missing, true);
  const file = { tasks: [task] };
  const alerts = operationReminderCandidates(file, now);
  const keys = new Set(alerts.map((alert) => alert.id));
  assert.equal(operationReminderCandidates(file, now + 1000).filter((alert) => !keys.has(alert.id)).length, 0);
  assert.equal(operationReminderCandidates({ tasks: [{ ...task, status: "Done" }, { ...task, status: "Not Applicable" }] }, now).length, 0);
});
