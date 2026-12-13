// Netlify Function: create a user account from the Admin Dashboard.
// Required Netlify environment variables:
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// The service role key must ONLY exist in Netlify environment variables.
import { createClient } from "@supabase/supabase-js";

export default async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return Response.json({ error: "Server is not configured." }, { status: 500 });
  }

  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Sign-in required." }, { status: 401 });

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) {
    return Response.json({ error: "Invalid session." }, { status: 401 });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("role,status")
    .eq("id", userData.user.id)
    .single();

  if (profile?.role !== "admin" || profile?.status !== "approved") {
    return Response.json({ error: "Admin permission required." }, { status: 403 });
  }

  let body;
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const displayName = String(body.display_name || "").trim();
  if (!email || password.length < 12) {
    return Response.json({ error: "Provide an email and a password of at least 12 characters." }, { status: 400 });
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { display_name: displayName }
  });
  if (createError) return Response.json({ error: createError.message }, { status: 400 });

  const { error: profileError } = await admin.from("profiles").upsert({
    id: created.user.id, display_name: displayName, role: "user", status: "approved", trial_started_at: new Date().toISOString(), access_until: new Date(Date.now() + 7 * 86400000).toISOString()
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return Response.json({ error: "Account profile could not be created." }, { status: 500 });
  }

  return Response.json({ ok: true, user_id: created.user.id });
};
