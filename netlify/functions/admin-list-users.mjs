// Returns profile details plus email addresses for the authenticated Master Admin only.
import { createClient } from "@supabase/supabase-js";

export default async (req) => {
  if (req.method !== "GET") return Response.json({ error: "Method not allowed." }, { status: 405 });
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return Response.json({ error: "Server is not configured." }, { status: 500 });
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Sign-in required." }, { status: 401 });
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData?.user) return Response.json({ error: "Invalid session." }, { status: 401 });
  const { data: actor } = await supabase.from("profiles").select("role,status").eq("id", authData.user.id).single();
  if (actor?.role !== "admin" || actor?.status !== "approved") return Response.json({ error: "Admin permission required." }, { status: 403 });
  const { data: profiles, error } = await supabase.from("profiles").select("id,display_name,role,status,created_at,trial_started_at,access_until").order("created_at", { ascending: false });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const users = [];
  for (let i = 0; i < (profiles || []).length; i += 100) {
    const { data, error: listError } = await supabase.auth.admin.listUsers({ page: Math.floor(i / 100) + 1, perPage: 100 });
    if (listError) return Response.json({ error: listError.message }, { status: 500 });
    users.push(...(data?.users || []));
    if ((data?.users || []).length < 100) break;
  }
  const emailById = new Map(users.map(u => [u.id, u.email || ""]));
  const { data: qrRows, error: qrError } = await supabase.from("qr_pages").select("owner_id");
  if (qrError) return Response.json({ error: "QR usage could not be loaded: " + qrError.message }, { status: 500 });
  const qrCounts = new Map();
  for (const row of (qrRows || [])) qrCounts.set(row.owner_id, (qrCounts.get(row.owner_id) || 0) + 1);
  return Response.json({ users: (profiles || []).map(p => ({ ...p, email: emailById.get(p.id) || "", qr_count: qrCounts.get(p.id) || 0 })) });
};
