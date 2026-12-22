// In-memory authentication for the local preview only; never contacts Supabase.
export function createPreviewAuth() {
  let session = { user: { id: "preview-owner", email: "demo@fsc.local" } };
  const listeners = new Set();
  const emit = (event) => listeners.forEach((listener) => listener(event, session));
  return {
    getSession: async () => ({ data: { session }, error: null }),
    getUser: async () => ({ data: { user: session?.user || null }, error: session ? null : new Error("No session") }),
    onAuthStateChange(callback) { listeners.add(callback); return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } }; },
    async signOut() { session = null; emit("SIGNED_OUT"); return { error: null }; },
    async signInWithPassword({ email }) { session = { user: { id: "preview-" + email.trim().toLowerCase(), email: email.trim() } }; emit("SIGNED_IN"); return { data: session, error: null }; },
    async signUp({ email }) { session = { user: { id: "preview-" + email.trim().toLowerCase(), email: email.trim() } }; emit("SIGNED_IN"); return { data: { ...session, session }, error: null }; },
  };
}
