import { t } from "../i18n/index.js";
export function PublicShareScreen({ share }) {
  if (share?.error) {
    return (
      <div className="publicShareShell">
        <section className="publicShareHero">
          <div>
            <p>{t("FSC Logistics / Customer View")}</p>
            <h1>{t("Share Link Unavailable")}</h1>
            <span className="badge">{t("Disabled")}</span>
          </div>
        </section>
        <section className="panel">
          <h2>{t("Link Status")}</h2>
          <p>{share.error}</p>
          <p>{t("Please contact FSC Lojistik for a fresh link.")}</p>
        </section>
      </div>
    );
  }

  const showPaymentStatus = Boolean(share.paymentStatus);
  const showCustomerAmount = Number(share.customerAmount || 0) > 0;

  return (
    <div className="publicShareShell">
      <section className="publicShareHero">
        <div>
          <p>{t("FSC Logistics / Customer View")}</p>
          <h1>{t("Shipment")} {share.id}</h1>
          <span className="badge">{t(share.status || t("Status not set"))}</span>
        </div>
        <div className="publicShareRoute">
          <small>{t("Route")}</small>
          <b>{share.pol || t("POL")} - {share.pod || t("POD")}</b>
        </div>
      </section>

      <section className="publicShareGrid">
        <div className="panel">
          <h2>{t("Shipment Overview")}</h2>
          <div className="detailGrid">
            <p><b>{t("Customer:")}</b> {share.customer || t("Not set")}</p>
            <p><b>{t("Booking No:")}</b> {share.bookingNo || t("Not set")}</p>
            <p><b>{t("Cargo:")}</b> {share.cargoType || t("Not set")}</p>
            <p><b>{t("Load:")}</b> {share.loadDescription || t("Not set")}</p>
            <p><b>{t("Cut-Off:")}</b> {share.cutOff || t("Not set")}</p>
            <p><b>{t("ETD / ETA:")}</b> {share.etd || t("Not set")} / {share.eta || t("Not set")}</p>
            {showPaymentStatus && <p><b>{t("Payment:")}</b> {share.paymentStatus}</p>}
            {showCustomerAmount && <p><b>{t("Invoice Amount:")}</b> {new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(share.customerAmount || 0))}</p>}
            <p><b>{t("Updated:")}</b> {share.sharedAt ? new Date(share.sharedAt).toLocaleString() : t("Not set")}</p>
          </div>
        </div>

        <div className="panel">
          <h2>{t("Documents")}</h2>
          {share.documents?.length ? (
            <div className="stackList">
              {share.documents.map((document) => (
                <div className="miniCard" key={document.id || document.name}>
                  <b>{document.type || t("Document")}</b>
                  <p>{document.name}</p>
                  <small>{document.uploadedAt ? new Date(document.uploadedAt).toLocaleString() : t("Upload date not set")}</small>
                  {document.customerCanDownload && document.downloadUrl ? (
                    <a className="ghostBtn publicDownloadLink" href={document.downloadUrl} download={document.name} target="_blank" rel="noreferrer">{t("Download")}</a>
                  ) : (
                    <small>{t("Download not enabled for this file.")}</small>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="emptyState">
              <b>{t("No shared documents listed.")}</b>
              <p>{t("The operations team will send files separately when needed.")}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
