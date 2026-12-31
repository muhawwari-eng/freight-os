import { useCallback, useEffect, useState } from "react";
import { ownedTables } from "../services/ownedStorageCore.js";
import { dedupeShipments } from "./freight.js";

export function useOwnedSync({ ownerId, enabled, shipments, customers, saveRows, onStatus }) {
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(null);
  const retrySync = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => {
    window.addEventListener("online", retrySync);
    return () => window.removeEventListener("online", retrySync);
  }, [retrySync]);
  useEffect(() => {
    if (!ownerId || !enabled) return;
    let current = true;
    onStatus("Saved locally - waiting to sync");
    const timer = setTimeout(async () => {
      onStatus("Syncing online...");
      try {
        await Promise.all([
          saveRows(ownedTables.shipments, ownerId, dedupeShipments(shipments), "SHP"),
          saveRows(ownedTables.customers, ownerId, customers, "CUS"),
        ]);
        if (current) { setError(null); onStatus("Saved online"); }
      } catch (failure) {
        if (current) { setError(failure); onStatus("Saved locally - online sync failed"); }
      }
    }, 700);
    return () => { current = false; clearTimeout(timer); };
  }, [ownerId, enabled, shipments, customers, saveRows, onStatus, attempt]);
  return { retrySync, syncError: error };
}
