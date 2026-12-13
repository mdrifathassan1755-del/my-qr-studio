
import { createClient } from "@supabase/supabase-js";

const reply = (body, status = 200) =>
  Response.json(body, { status });

export default async (req) => {
  if (!["GET", "POST"].includes(req.method)) {
    return reply({ error: "Method not allowed." }, 405);
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return reply({ error: "Server is not configured." }, 500);
  }

  const token = (req.headers.get("authorization") || "")
    .replace(/^Bearer\s+/i, "");

  if (!token) {
    return reply({ error: "Sign-in required." }, 401);
  }

  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });

  const { data: auth, error: authError } =
    await db.auth.getUser(token);

  if (authError || !auth?.user) {
    return reply({ error: "Invalid session." }, 401);
  }

  const { data: actor, error: actorError } =
    await db.from("profiles")
      .select("role,status")
      .eq("id", auth.user.id)
      .single();

  if (
    actorError ||
    actor?.role !== "admin" ||
    actor?.status !== "approved"
  ) {
    return reply({
      error: "শুধু MASTER ADMIN এই সেটিং পরিবর্তন করতে পারবেন।"
    }, 403);
  }

  if (req.method === "GET") {
    const { data, error } = await db.from("app_settings")
      .select("moderation_enabled")
      .eq("id", "global")
      .single();

    if (error) {
      return reply({
        error: "Moderation settings table পাওয়া যায়নি।"
      }, 503);
    }

    return reply({ enabled: !!data.moderation_enabled });
  }

  let body;

  try {
    body = await req.json();
  } catch {
    return reply({ error: "Invalid JSON." }, 400);
  }

  if (typeof body.enabled !== "boolean") {
    return reply({
      error: "enabled true/false হতে হবে।"
    }, 400);
  }

  const { data, error } = await db.from("app_settings")
    .upsert({
      id: "global",
      moderation_enabled: body.enabled,
      updated_at: new Date().toISOString(),
      updated_by: auth.user.id
    }, { onConflict: "id" })
    .select("moderation_enabled")
    .single();

  if (error) {
    return reply({
      error: "সেটিং সেভ হয়নি। Migration এবং database permission পরীক্ষা করো।"
    }, 500);
  }

  return reply({
    ok: true,
    enabled: !!data.moderation_enabled
  });
};
