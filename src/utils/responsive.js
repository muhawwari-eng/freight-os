import { useSyncExternalStore } from "react";

const query = "(max-width: 760px)";
function subscribe(listener) {
  const media = window.matchMedia(query);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
export function useSmallScreen() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
