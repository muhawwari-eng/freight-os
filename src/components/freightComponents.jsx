import { t } from "../i18n/index.js";
import { portLabel } from "../data/defaults";
import { generateReceiptPdf } from "../services/pdf";
import { calcExpensesUsd, calcMargin, calcNetProfit, calcSalesUsd, calcSingleTransportTry, calcTotalCostUsd, calcTransportTry, formatMonthLabel, getDaysLeft, getExpenses, getPaidByTypeUsd, getPaymentStatusLabel, getPaymentSummary, getPayments, getProgress, getPurchaseDueUsd, getTransports, money } from "../utils/freight";

export function FormField({ label, children }) {
  return (
    <div className="formGroup">
      <label>{t(label)}</label>
      {children}
    </div>
  );
}

export function StatusSelect({ value, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="Draft">{t("Draft")}</option>
      <option value="Booked">{t("Booked")}</option>
      <option value="Loading">{t("Loading")}</option>
      <option value="In Transit">{t("In Transit")}</option>
      <option value="At Sea">{t("At Sea")}</option>
      <option value="At Port">{t("At Port")}</option>
      <option value="Arrived">{t("Arrived")}</option>
      <option value="Completed">{t("Completed")}</option>
    </select>
  );
}

export function PaymentSelect({ value, onChange, disabled = false }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      <option value="Unpaid">{t("Unpaid")}</option>
      <option value="Partially Paid">{t("Partially Paid")}</option>
      <option value="Fully Paid">{t("Fully Paid")}</option>
    </select>
  );
}

export function CargoSelect({ value, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="FCL">{t("FCL - Full Container Load")}</option>
      <option value="LCL">{t("LCL Sea - Partial / CBM")}</option>
      <option value="Air">{t("Air Freight - Partial / KG")}</option>
      <option value="RoadFull">{t("Road Full Truck")}</option>
      <option value="Road">{t("Road Partial - CBM")}</option>
      <option value="CrossFCL">{t("Cross Trade - FCL")}</option>
      <option value="Cross">{t("Cross Trade - CBM")}</option>
    </select>
  );
}

export function ContainerSelect({ value, onChange }) {
  const containerTypes = [
    ["20GP", "20GP - Standard"],
    ["40GP", "40GP - Standard"],
    ["40HC", "40HC - High Cube"],
    ["45HC", "45HC - High Cube"],
    ["20OT", "20OT - Open Top"],
    ["40OT", "40OT - Open Top"],
    ["20FR", "20FR - Flat Rack"],
    ["40FR", "40FR - Flat Rack"],
    ["20RF", "20RF - Reefer"],
    ["40RF", "40RF - Reefer"],
    ["20TK", "20TK - Tank"],
    ["40NOR", "40NOR - Non Operating Reefer"],
  ];
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {!containerTypes.some(([code]) => code === value) && <option value={value || ""}>{value || t("Not set")}</option>}
      {containerTypes.map(([code, label]) => (
        <option key={code} value={code}>{t(label)}</option>
      ))}
    </select>
  );
}

export function PortSelect({ value, ports, onChange, disabled = false }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      <option value="">{t("Select Port")}</option>
      {ports.map((port) => (
        <option key={port.code} value={port.name}>{portLabel(port)}</option>
      ))}
    </select>
  );
}

export function CustomerSelect({ value, customers, onChange, disabled = false }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      <option value="">{t("Select Customer")}</option>
      {customers.map((customer) => (
        <option key={customer.id} value={customer.name}>{customer.name}</option>
      ))}
    </select>
  );
}

export function SupplierSelect({ value, suppliers, onChange, disabled = false }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      <option value="">{t("Select Company")}</option>
      {suppliers.map((supplier) => (
        <option key={supplier.id} value={supplier.name}>{supplier.name} - {t(supplier.type)}</option>
      ))}
    </select>
  );
}

export function Card({ icon, title, value, children }) {
  return (
    <div className="card">
      <span className="cardIcon">{icon}</span>
      <p>{t(title)}</p>
      <h2>{value}</h2>
      {children}
    </div>
  );
}


export function DashboardCharts({ charts }) {
  return (
    <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16, marginBottom: 18 }}>
      <SimpleBarChart title={t("📈 Monthly Profit")} rows={charts.monthlyProfit} emptyText="No profit data yet" />
      <SimpleBarChart title={t("💰 Monthly Collections")} rows={charts.monthlyCollections} emptyText="No collections yet" />
      <HorizontalBarList title={t("🏆 Top Customers")} rows={charts.topCustomers} emptyText="No customer revenue yet" />
      <HorizontalBarList title={t("💸 Expenses by Company")} rows={charts.expensesByCompany} emptyText="No expenses yet" />
    </section>
  );
}

export function SimpleBarChart({ title, rows, emptyText }) {
  const max = Math.max(...(rows || []).map((row) => Math.abs(Number(row.value || 0))), 1);
  return (
    <div className="panel" style={{ minHeight: 260 }}>
      <h2>{t(title)}</h2>
      {(!rows || rows.length === 0) ? (
        <p>{emptyText}</p>
      ) : (
        <div style={{ display: "flex", alignItems: "end", gap: 10, height: 170, paddingTop: 16, borderBottom: "1px solid rgba(148, 163, 184, 0.35)" }}>
          {rows.map((row) => {
            const height = Math.max((Math.abs(Number(row.value || 0)) / max) * 145, 6);
            return (
              <div key={row.name} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, minWidth: 28 }} title={`${row.name}: ${money(row.value)}`}>
                <small style={{ fontSize: 10, opacity: 0.75 }}>{money(row.value)}</small>
                <div style={{ width: "100%", maxWidth: 34, height, borderRadius: "10px 10px 2px 2px", background: Number(row.value || 0) < 0 ? "#ef4444" : "#16a34a" }} />
                <small style={{ fontSize: 10, transform: "rotate(-25deg)", whiteSpace: "nowrap", marginTop: 10 }}>{formatMonthLabel(row.name)}</small>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function HorizontalBarList({ title, rows, emptyText }) {
  const max = Math.max(...(rows || []).map((row) => Math.abs(Number(row.value || 0))), 1);
  return (
    <div className="panel" style={{ minHeight: 260 }}>
      <h2>{t(title)}</h2>
      {(!rows || rows.length === 0) ? (
        <p>{emptyText}</p>
      ) : (
        <div className="stackList">
          {rows.map((row) => {
            const width = Math.max((Math.abs(Number(row.value || 0)) / max) * 100, 4);
            return (
              <div key={row.name} className="miniCard">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <b>{row.name}</b>
                  <span>{money(row.value)}</span>
                </div>
                <div className="progress"><div style={{ width: `${width}%` }} /></div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ShipmentCard({ shipment, exchangeRate, canSeeFinance, onOpen }) {
  const daysLeft = getDaysLeft(shipment.cutOff);
  return (
    <button className="shipmentCard" onClick={onOpen}>
      <div>
        <b>{shipment.customer}</b>
        <h3>{shipment.vessel || shipment.line}</h3>
        <p>{shipment.pol} → {shipment.pod}</p>
        <p>{t("✂ Cut-Off:")} {daysLeft === null ? t("Not set") : `${shipment.cutOff} (${daysLeft} days left)`}</p>
      </div>
      <span className="badge">{t(shipment.status)}</span>
      <div className="progress"><div style={{ width: `${getProgress(shipment)}%` }} /></div>
      {canSeeFinance && <strong>{money(calcNetProfit(shipment, exchangeRate))}</strong>}
    </button>
  );
}

export function ProfitCard({ shipment, exchangeRate }) {
  const margin = calcMargin(shipment, exchangeRate);
  return (
    <div className="profitCard">
      <b>{shipment.id} — {shipment.customer}</b>
      <p>{t("Sale:")} {money(calcSalesUsd(shipment, exchangeRate))} {t("| Cost:")} {money(calcTotalCostUsd(shipment, exchangeRate))} {t("| Margin:")} {margin.toFixed(1)}%</p>
      <strong>{money(calcNetProfit(shipment, exchangeRate))}</strong>
      <div className="progress"><div style={{ width: `${Math.min(Math.max(margin, 3), 100)}%` }} /></div>
    </div>
  );
}


export function PaymentSummaryBox({ shipment, exchangeRate }) {
  const summary = getPaymentSummary(shipment, exchangeRate);
  const rows = [
    { type: "Customer Receipt", label: "Customer Collection", due: summary.receivableDue, paid: summary.receivablePaid, remaining: summary.receivableRemaining },
    { type: "Ocean Freight", label: "Ocean Freight", due: getPurchaseDueUsd(shipment, "Ocean Freight", exchangeRate), paid: getPaidByTypeUsd(shipment, "Ocean Freight", exchangeRate), remaining: Math.max(getPurchaseDueUsd(shipment, "Ocean Freight", exchangeRate) - getPaidByTypeUsd(shipment, "Ocean Freight", exchangeRate), 0) },
    { type: "Local Transport", label: "Local Transport", due: getPurchaseDueUsd(shipment, "Local Transport", exchangeRate), paid: getPaidByTypeUsd(shipment, "Local Transport", exchangeRate), remaining: Math.max(getPurchaseDueUsd(shipment, "Local Transport", exchangeRate) - getPaidByTypeUsd(shipment, "Local Transport", exchangeRate), 0) },
    { type: "Expense", label: "Expenses", due: getPurchaseDueUsd(shipment, "Expense", exchangeRate), paid: getPaidByTypeUsd(shipment, "Expense", exchangeRate), remaining: Math.max(getPurchaseDueUsd(shipment, "Expense", exchangeRate) - getPaidByTypeUsd(shipment, "Expense", exchangeRate), 0) },
  ];

  return (
    <div className="note mt">
      <h3>{t("Payments Status")}</h3>
      <div className="detailGrid">
        <p><b>{t("Total Payables Paid:")}</b> {money(summary.payablePaid)}</p>
        <p><b>{t("Total Payables Remaining:")}</b> {money(summary.payableRemaining)}</p>
        <p><b>{t("Customer Collected:")}</b> {money(summary.receivablePaid)}</p>
        <p><b>{t("Customer Remaining:")}</b> {money(summary.receivableRemaining)}</p>
      </div>
      {rows.map((row) => (
        <div className="transportLine" key={row.type}>
          <span>{t(row.label)} {t("— Due")} {money(row.due)} {t("/ Paid")} {money(row.paid)} {t("/ Remaining")} {money(row.remaining)}</span>
          <b>{t(getPaymentStatusLabel(shipment, row.type, exchangeRate))}</b>
        </div>
      ))}
    </div>
  );
}

export function ReceivablesList({ shipments, exchangeRate, canManagePayments, deletePayment, onOpen }) {
  const rows = shipments.map((shipment) => ({
    shipment,
    summary: getPaymentSummary(shipment, exchangeRate),
    receipts: getPayments(shipment).filter((payment) => payment.purchaseType === "Customer Receipt"),
  }));

  const totals = rows.reduce(
    (acc, row) => {
      acc.invoice += row.summary.receivableDue;
      acc.collected += row.summary.receivablePaid;
      acc.remaining += row.summary.receivableRemaining;
      return acc;
    },
    { invoice: 0, collected: 0, remaining: 0 }
  );

  return (
    <div className="stackList">
      <h3>{t("Customer Receivables")}</h3>
      <div className="detailGrid">
        <p><b>{t("Invoice Total:")}</b> {money(totals.invoice)}</p>
        <p><b>{t("Collected:")}</b> {money(totals.collected)}</p>
        <p><b>{t("Remaining:")}</b> {money(totals.remaining)}</p>
      </div>
      {rows.map(({ shipment, summary, receipts }) => (
        <div className="note" key={`receivable-${shipment.id}`}>
          <div className="panelHead">
            <div>
              <h3>{shipment.bookingNo && shipment.bookingNo !== "Not set" ? shipment.bookingNo : shipment.id}</h3>
              <p>{shipment.customer} — {shipment.pol} → {shipment.pod}</p>
            </div>
            <button className="ghostBtn" onClick={() => onOpen(shipment)}>{t("Open")}</button>
          </div>
          <div className="detailGrid">
            <p><b>{t("Invoice Amount:")}</b> {money(summary.receivableDue)}</p>
            <p><b>{t("Collected:")}</b> {money(summary.receivablePaid)}</p>
            <p><b>{t("Remaining:")}</b> {money(summary.receivableRemaining)}</p>
            <p><b>{t("Status:")}</b> {t(getPaymentStatusLabel(shipment, "Customer Receipt", exchangeRate))}</p>
          </div>
          {receipts.length === 0 && <p>{t("No customer collections yet.")}</p>}
          {receipts.map((payment) => (
            <div className="transportLine" key={payment.id}>
              <span>{payment.paidDate} — {money(payment.amount, payment.currency)} — {payment.note || t("No note")}</span>
              <div className="actions">
                <button className="ghostBtn" onClick={() => generateReceiptPdf(shipment, payment, exchangeRate)}>{t("Generate Receipt")}</button>
                {canManagePayments && <button className="dangerBtn" onClick={() => deletePayment(shipment.id, payment.id)}>{t("Delete")}</button>}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function PaymentsList({ shipments, exchangeRate, canManagePayments, deletePayment, onEdit, onOpen }) {
  return (
    <div className="note">
      <h3>{t("Payments Overview")}</h3>
      <div className="miniList">
        {shipments.map((shipment) => {
          const summary = getPaymentSummary(shipment, exchangeRate);
          return (
            <div className="miniCard" key={shipment.id}>
              <b>{shipment.id} - {shipment.customer}</b>
              <p>{t("Payables paid:")} {money(summary.payablePaid)} {t("/ remaining:")} {money(summary.payableRemaining)}</p>
              <p>{t("Customer collected:")} {money(summary.receivablePaid)} {t("/ remaining:")} {money(summary.receivableRemaining)}</p>
              <div className="actions mt">
                <button className="ghostBtn" onClick={() => onOpen(shipment)}>{t("Open Shipment")}</button>
              </div>
              {getPayments(shipment).length === 0 && <p>{t("No payment records.")}</p>}
              {getPayments(shipment).map((payment) => (
                <div className="transportLine" key={payment.id}>
                  <span>{payment.paidDate} - {t(payment.purchaseType)} - {payment.company || t("No company")} - {money(payment.amount, payment.currency || "USD")}</span>
                  {canManagePayments && (
                    <div className="actions">
                      {payment.purchaseType !== "Customer Receipt" && <button className="ghostBtn" onClick={() => onEdit(shipment.id, payment)}>{t("Edit")}</button>}
                      <button className="dangerBtn" onClick={() => deletePayment(shipment.id, payment.id)}>{t("Delete")}</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TransportList({ shipments, deleteTransport, canSeeFinance }) {
  return (
    <div className="note">
      <h3>{t("Transport Costs by Shipment")}</h3>
      <div className="miniList">
        {shipments.map((s) => (
          <div className="miniCard" key={s.id}>
            <b>{s.id} - {s.customer}</b>
            <p>{t("Total:")} {canSeeFinance ? money(calcTransportTry(s), "TRY") : t("Hidden")} / {getTransports(s).length} {t("records")}</p>
            {getTransports(s).map((t, index) => (
              <div className="transportLine" key={`${s.id}-transport-${index}`}>
                <span>{t.company} {t("- Trucks:")} {t.truckQty || 1} {t("- VAT:")} {t.taxRate || 0}% - {canSeeFinance ? money(calcSingleTransportTry(t), "TRY") : t("Hidden")}</span>
                <button className="dangerBtn" onClick={() => deleteTransport(s.id, index)}>{t("Delete")}</button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExpenseList({ shipments, deleteExpense, canEditCore }) {
  return (
    <div className="note">
      <h3>{t("Expenses by Shipment")}</h3>
      <div className="miniList">
        {shipments.map((s) => (
          <div className="miniCard" key={s.id}>
            <b>{s.id} - {s.customer}</b>
            <p>{t("Total expenses:")} {money(calcExpensesUsd(s))}</p>
            {getExpenses(s).map((e, index) => (
              <div className="transportLine" key={`${s.id}-expense-${index}`}>
                <span>{e.company || t("No company")} - {e.type}: {e.description || t("No description")} - {money(e.amountUsd)}</span>
                {canEditCore && <button className="dangerBtn" onClick={() => deleteExpense(s.id, index)}>{t("Delete")}</button>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
