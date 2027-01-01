import { Plus, Trash2 } from "lucide-react";
import { t } from "../i18n";
import { ContainerSelect, FormField } from "./freightComponents";
import { shipmentContainers, containerFields } from "../utils/containers";

export function ContainerEditor({ shipment, onChange, readOnly = false, structureLocked = false }) {
  const containers = shipmentContainers(shipment);
  const update = (next) => onChange(containerFields(next));
  const change = (id, field, value) => update(containers.map((container) => container.id === id ? { ...container, [field]: value } : container));
  return <section className="containerEditor">
    <div className="panelHead"><h3>{t("Containers")} <small>({containers.length})</small></h3>
      {!readOnly && !structureLocked && <button type="button" className="ghostBtn" title={t("Add Container")} onClick={() => update([...containers, { id: crypto.randomUUID(), type: containers.at(-1)?.type || shipment.containerType || "40HC", number: "", loadingDate: "" }])}><Plus size={16} />{t("Add Container")}</button>}
    </div>
    <div className="containerRows">{containers.map((container, index) => <div className="containerRow" key={container.id}>
      <b className="containerIndex">{index + 1}</b>
      <FormField label={t("Container Type")}>{readOnly || structureLocked ? <strong>{container.type || t("Not set")}</strong> : <ContainerSelect value={container.type} onChange={(value) => change(container.id, "type", value)} />}</FormField>
      <FormField label={t("Container Number")}>{readOnly ? <span>{container.number || "-"}</span> : <input aria-label={`${t("Container Number")} ${index + 1}`} value={container.number || ""} onChange={(event) => change(container.id, "number", event.target.value)} />}</FormField>
      <FormField label={t("Loading Date")}>{readOnly ? <span>{container.loadingDate || "-"}</span> : <input aria-label={`${t("Loading Date")} ${index + 1}`} type="date" value={container.loadingDate || ""} onChange={(event) => change(container.id, "loadingDate", event.target.value)} />}</FormField>
      {!readOnly && !structureLocked && <button type="button" className="ghostBtn" title={t("Remove Container")} aria-label={`${t("Remove Container")} ${index + 1}`} disabled={containers.length <= 1} onClick={() => update(containers.filter((row) => row.id !== container.id))}><Trash2 size={16} /></button>}
    </div>)}</div>
  </section>;
}
