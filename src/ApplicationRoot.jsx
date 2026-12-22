import { useTranslation } from "react-i18next";
import App from "./App";
import { SessionGate } from "./components/SessionGate";
import { supabase } from "./supabase";
import { isPublicShareRoute } from "./utils/preferences";

export function ApplicationRoot() {
  useTranslation();
  if (isPublicShareRoute(window.location.search)) return <App />;
  return <SessionGate auth={supabase.auth}>{(user) => <App key={user.id} authenticatedUser={user} />}</SessionGate>;
}
