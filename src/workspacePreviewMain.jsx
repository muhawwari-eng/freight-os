import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { WorkspacePreview } from "./workspacePreview";
import { PreferencesProvider } from "./components/PreferencesProvider";
import { SessionGate } from "./components/SessionGate";
import { createPreviewAuth } from "./previewAuth";
import "./styles/appearance.css";

const auth = createPreviewAuth();
if (import.meta.env.DEV) createRoot(document.getElementById("root")).render(<StrictMode><PreferencesProvider><SessionGate auth={auth}>{(user) => <WorkspacePreview key={user.id} user={user} onSignOut={() => auth.signOut()} />}</SessionGate></PreferencesProvider></StrictMode>);
