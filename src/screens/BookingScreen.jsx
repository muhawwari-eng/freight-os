import { t } from "../i18n/index.js";
import { ContainerSelect, CustomerSelect, FormField, PaymentSelect, PortSelect, StatusSelect, SupplierSelect } from "../components/freightComponents";
import { getLocationType } from "../data/defaults";
import { isAirShipment, isFclShipment, isFullTruckShipment } from "../utils/freight";

const shipmentModes = [
  { key: "Sea", title: "Sea", description: "FCL containers or LCL sea cargo", cargoType: "FCL" },
  { key: "Road", title: "Road", description: "Full truck or partial road freight", cargoType: "Road" },
  { key: "Air", title: "Air", description: "Chargeable weight by actual or volumetric KG", cargoType: "Air" },
  { key: "Cross", title: "Cross", description: "Cross trade / cross operation file", cargoType: "Cross" },
];

function getModeFromCargo(cargoType) {
  if (cargoType === "Air") return "Air";
  if (["Road", "RoadFull"].includes(cargoType)) return "Road";
  if (["Cross", "CrossFCL"].includes(cargoType)) return "Cross";
  return "Sea";
}

function BookingSection({ title, children }) {
  return (
    <div className="bookingSection">
      <h3>{t(title)}</h3>
      <div className="formGrid">{children}</div>
    </div>
  );
}

export function BookingScreen({ addShipmentFromForm, bookingForm, customers, updateBooking, suppliers, ports }) {
  const mode = getModeFromCargo(bookingForm.cargoType);
  const isFcl = isFclShipment(bookingForm);
  const isAir = isAirShipment(bookingForm);
  const isFullTruck = isFullTruckShipment(bookingForm);
  const isSea = mode === "Sea";
  const isRoad = mode === "Road";
  const isCross = mode === "Cross";
  const routeLocations = ports.filter((location) => {
    const type = getLocationType(location);
    if (isAir) return type === "Airport";
    if (isSea || isCross) return type === "Seaport" || type === "Sea Destination";
    return type !== "Airport";
  });
  const carrierCompanies = suppliers.filter((supplier) => {
    if (isAir) return supplier.type === "Airline";
    if (isRoad) return supplier.type === "Road Transport";
    if (isSea) return supplier.type === "Shipping Line";
    return ["Shipping Line", "Agent", "Operation Supplier", "Supplier", "Other"].includes(supplier.type);
  });

  function selectMode(nextMode) {
    const selected = shipmentModes.find((item) => item.key === nextMode);
    updateBooking("cargoType", selected?.cargoType || "FCL");
    updateBooking("line", "");
    updateBooking("pol", "");
    updateBooking("pod", "");
  }

  return (
    <section className="panel bookingWorkspace">
      <div className="panelHead">
        <div>
          <h2>{t("New Booking")}</h2>
          <p className="smallText">{t("Choose the shipment operation first, then fill only the fields needed for that type.")}</p>
        </div>
      </div>

      <div className="shipmentModeGrid">
        {shipmentModes.map((item) => (
          <button key={item.key} type="button" className={mode === item.key ? "active" : ""} onClick={() => selectMode(item.key)}>
            <b>{t(item.title)}</b>
            <span>{t(item.description)}</span>
          </button>
        ))}
      </div>

      {isSea && (
        <div className="bookingTypeSwitch">
          <button type="button" className={bookingForm.cargoType === "FCL" ? "active" : ""} onClick={() => updateBooking("cargoType", "FCL")}>{t("FCL Containers")}</button>
          <button type="button" className={bookingForm.cargoType === "LCL" ? "active" : ""} onClick={() => updateBooking("cargoType", "LCL")}>{t("LCL Sea / CBM")}</button>
        </div>
      )}

      {isRoad && (
        <div className="bookingTypeSwitch">
          <button type="button" className={bookingForm.cargoType === "RoadFull" ? "active" : ""} onClick={() => updateBooking("cargoType", "RoadFull")}>{t("Full Truck")}</button>
          <button type="button" className={bookingForm.cargoType === "Road" ? "active" : ""} onClick={() => updateBooking("cargoType", "Road")}>{t("Partial Road / CBM")}</button>
        </div>
      )}

      {isCross && (
        <div className="bookingTypeSwitch">
          <button type="button" className={bookingForm.cargoType === "CrossFCL" ? "active" : ""} onClick={() => updateBooking("cargoType", "CrossFCL")}>{t("Cross FCL")}</button>
          <button type="button" className={bookingForm.cargoType === "Cross" ? "active" : ""} onClick={() => updateBooking("cargoType", "Cross")}>{t("Cross Partial / CBM")}</button>
        </div>
      )}

      <form onSubmit={addShipmentFromForm} className="bookingFlow">
        <BookingSection title={t("File & Parties")}>
          <FormField label={t("Entry Date")}><input type="date" value={bookingForm.entryDate} onChange={(e) => updateBooking("entryDate", e.target.value)} required /></FormField>
          <FormField label={t("Client Name")}><CustomerSelect value={bookingForm.customer} customers={customers} onChange={(value) => updateBooking("customer", value)} /></FormField>
          <FormField label={isAir ? t("Airline / Supplier") : isRoad ? t("Road Carrier / Supplier") : t("Carrier / Supplier Company")}><SupplierSelect value={bookingForm.line} suppliers={carrierCompanies} onChange={(value) => updateBooking("line", value)} /></FormField>
          <FormField label={t("Booking / Reference No")}><input value={bookingForm.bookingNo} onChange={(e) => updateBooking("bookingNo", e.target.value)} /></FormField>
        </BookingSection>

        <BookingSection title={isAir ? t("Air Route") : isRoad ? t("Road Route") : isCross ? t("Cross Route") : t("Sea Route")}>
          <FormField label={isAir ? t("Origin Airport") : t("POL / Origin")}><PortSelect value={bookingForm.pol} ports={routeLocations} onChange={(value) => updateBooking("pol", value)} /></FormField>
          <FormField label={isAir ? t("Destination Airport") : t("POD / Destination")}><PortSelect value={bookingForm.pod} ports={routeLocations} onChange={(value) => updateBooking("pod", value)} /></FormField>
          {isSea && <FormField label={t("Vessel Name")}><input value={bookingForm.vessel} onChange={(e) => updateBooking("vessel", e.target.value)} /></FormField>}
          {isCross && <FormField label={t("Cross Operation Note")}><input value={bookingForm.vessel} onChange={(e) => updateBooking("vessel", e.target.value)} placeholder={t("Optional reference or routing note")} /></FormField>}
        </BookingSection>

        <BookingSection title={t("Cargo Details")}>
          <FormField label={t("Shipment Type")}><input value={bookingForm.cargoType === "LCL" ? "Sea LCL" : bookingForm.cargoType === "RoadFull" ? "Road Full Truck" : bookingForm.cargoType === "CrossFCL" ? "Cross FCL" : bookingForm.cargoType} disabled /></FormField>
          {isFcl && <FormField label={t("Container Type")}><ContainerSelect value={bookingForm.containerType} onChange={(value) => updateBooking("containerType", value)} /></FormField>}
          {isFcl && <FormField label={t("Container Quantity")}><input type="number" min="0" step="1" value={bookingForm.qty} onChange={(e) => updateBooking("qty", e.target.value)} /></FormField>}
          {isFullTruck && <FormField label={t("Truck Quantity")}><input type="number" min="0" step="1" value={bookingForm.qty} onChange={(e) => updateBooking("qty", e.target.value)} /></FormField>}
          {!isFcl && !isFullTruck && <FormField label={t("Package Count")}><input type="number" min="0" step="1" value={bookingForm.packageCount} onChange={(e) => updateBooking("packageCount", e.target.value)} /></FormField>}
          {!isFcl && !isFullTruck && !isAir && <FormField label={t("CBM")}><input type="number" min="0" step="0.001" value={bookingForm.cbm} onChange={(e) => updateBooking("cbm", e.target.value)} required /></FormField>}
          {!isFcl && !isFullTruck && <FormField label={t("Actual Weight KG")}><input type="number" min="0" step="0.01" value={bookingForm.actualWeightKg} onChange={(e) => updateBooking("actualWeightKg", e.target.value)} /></FormField>}
          {isAir && <FormField label={t("Volumetric Weight KG")}><input type="number" min="0" step="0.01" value={bookingForm.volumetricWeightKg} onChange={(e) => updateBooking("volumetricWeightKg", e.target.value)} /></FormField>}
        </BookingSection>

        <BookingSection title={t("Schedule & Status")}>
          {isSea && <FormField label={t("Cut-Off Date")}><input type="date" value={bookingForm.cutOff} onChange={(e) => updateBooking("cutOff", e.target.value)} /></FormField>}
          {!isSea && <FormField label={t("Pickup / Ready Date")}><input type="date" value={bookingForm.cutOff} onChange={(e) => updateBooking("cutOff", e.target.value)} /></FormField>}
          <FormField label={isAir ? t("Flight / Departure Date") : t("ETD")}><input type="date" value={bookingForm.etd} onChange={(e) => updateBooking("etd", e.target.value)} /></FormField>
          <FormField label={isAir ? t("Arrival Date") : t("ETA")}><input type="date" value={bookingForm.eta} onChange={(e) => updateBooking("eta", e.target.value)} /></FormField>
          <FormField label={t("Shipment Status")}><StatusSelect value={bookingForm.status} onChange={(value) => updateBooking("status", value)} /></FormField>
          <FormField label={t("Payment Status")}><PaymentSelect value={bookingForm.paymentStatus} onChange={(value) => updateBooking("paymentStatus", value)} /></FormField>
        </BookingSection>

        <div className="bookingSubmitBar">
          <div>
            <b>{t(mode)} {t("booking")}</b>
            <p>{isFcl ? t("Full container files are billed per container.") : isFullTruck ? t("Full road files are billed per truck.") : isAir ? t("Air freight is billed by chargeable KG.") : t("Partial files are billed by CBM.")}</p>
          </div>
          <button className="saveBtn" type="submit">{t("Save Booking")}</button>
        </div>
      </form>
    </section>
  );
}
