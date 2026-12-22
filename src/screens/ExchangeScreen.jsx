import { t } from "../i18n/index.js";
import { FormField } from "../components/freightComponents";

export function ExchangeScreen({ activeFxRate, fxSettings, setFxSettings, updateAutoRate, fxLoading }) {
  return (
          <section className="panel">
            <div className="panelHead">
              <div>
                <h2>{t("Exchange Rate Center")}</h2>
                <p>{t("Manage TRY/USD rate used to convert local transport costs into USD profit calculations.")}</p>
              </div>
              <span className="badge">{t("Active Rate:")} {activeFxRate} {t("TRY/USD")}</span>
            </div>

            <div className="exchangeGrid">
              <div className="editBox">
                <h3>{t("Manual Rate")}</h3>
                <FormField label={t("Manual TRY/USD Rate")}>
                  <input
                    type="number"
                    step="0.0001"
                    value={fxSettings.manualRate}
                    onChange={(e) => setFxSettings((prev) => ({ ...prev, manualRate: Number(e.target.value), mode: "manual", updatedAt: new Date().toLocaleString() }))}
                  />
                </FormField>
                <button className="saveBtn mt" onClick={() => setFxSettings((prev) => ({ ...prev, mode: "manual", updatedAt: new Date().toLocaleString() }))}>{t("Use Manual Rate")}</button>
              </div>

              <div className="editBox">
                <h3>{t("Automatic Rate")}</h3>
                <p>{t("Current automatic rate:")} <b>{fxSettings.autoRate}</b></p>
                <p>{t("Last update:")} {fxSettings.updatedAt}</p>
                <div className="actions mt">
                  <button className="saveBtn" onClick={updateAutoRate} disabled={fxLoading}>{fxLoading ? t("Updating...") : t("Update Automatically")}</button>
                  <button className="ghostBtn" onClick={() => setFxSettings((prev) => ({ ...prev, mode: "auto" }))}>{t("Use Auto Rate")}</button>
                </div>
              </div>
            </div>

            <div className="note mt">
              <h3>{t("Important FX Rule")}</h3>
              <p>{t("The active exchange rate is used for new bookings only. Old shipments keep their own rate to protect historical profit accuracy.")}</p>
            </div>
          </section>

  );
}
