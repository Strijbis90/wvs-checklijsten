import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const roles = new Set(["central_admin", "coordinator", "unit_admin", "employee"]);
const rolesWithoutUnit = new Set(["central_admin", "coordinator"]);

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json(405, { error: "Alleen POST is toegestaan." });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = req.headers.get("Authorization");

  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json(500, { error: "De serverfunctie is niet volledig geconfigureerd." });
  }
  if (!authHeader) {
    return json(401, { error: "Log opnieuw in." });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return json(401, { error: "Log opnieuw in." });
  }

  const { data: actor, error: actorError } = await userClient
    .from("profiles")
    .select("id, role, active")
    .eq("id", userData.user.id)
    .single();

  if (actorError || !actor || actor.role !== "central_admin" || !actor.active) {
    return json(403, { error: "Alleen een actieve centrale beheerder mag dit doen." });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "De aanvraag is ongeldig." });
  }

  const action = body.action;
  const origin = req.headers.get("origin") || supabaseUrl;
  const redirectTo = `${origin.replace(/\/$/, "")}/wachtwoord`;

  if (action === "create") {
    const email = String(body.email || "").trim().toLowerCase();
    const fullName = String(body.full_name || "").trim();
    const role = body.role;
    const workUnitId = rolesWithoutUnit.has(role) ? null : body.work_unit_id;

    if (!email.includes("@")) return json(400, { error: "Vul een geldig e-mailadres in." });
    if (!fullName) return json(400, { error: "Vul een naam in." });
    if (!roles.has(role)) return json(400, { error: "Kies een geldige rol." });
    if (!rolesWithoutUnit.has(role) && !workUnitId) {
      return json(400, { error: "Kies een werkeenheid." });
    }

    if (workUnitId) {
      const { data: unit } = await userClient
        .from("work_units")
        .select("id, active")
        .eq("id", workUnitId)
        .maybeSingle();
      if (!unit || !unit.active) {
        return json(400, { error: "Kies een actieve werkeenheid." });
      }
    }

    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
      redirectTo,
    });
    if (inviteError || !invited.user) {
      const message = inviteError?.message?.toLowerCase().includes("already")
        ? "Dit e-mailadres heeft al een account."
        : "De uitnodiging kon niet worden verstuurd. Controleer de e-mailinstellingen van Supabase.";
      return json(400, { error: message });
    }

    const { data: updated, error: updateError } = await userClient
      .from("profiles")
      .update({ full_name: fullName, role, work_unit_id: workUnitId, active: true })
      .eq("id", invited.user.id)
      .select("id");

    if (updateError || !updated?.length) {
      await admin.auth.admin.deleteUser(invited.user.id);
      return json(400, { error: updateError?.message || "Het account kon niet worden ingericht." });
    }

    const { error: auditError } = await userClient.rpc("record_auth_event", {
      target_id: invited.user.id,
      event_action: "auth_invite",
      event_summary: `Uitnodiging verstuurd naar ${email}`,
    });
    if (auditError) console.error(auditError.message);

    return json(200, { ok: true });
  }

  const targetId = body.target_id;
  if (!targetId) return json(400, { error: "Kies een gebruiker." });
  if (targetId === actor.id && action === "deactivate") {
    return json(400, { error: "Je kunt je eigen account niet deactiveren." });
  }

  const { data: target, error: targetError } = await userClient
    .from("profiles")
    .select("id, email, active, role")
    .eq("id", targetId)
    .maybeSingle();

  if (targetError || !target) return json(404, { error: "Gebruiker niet gevonden." });

  if (action === "deactivate") {
    const { error: updateError } = await userClient
      .from("profiles")
      .update({ active: false })
      .eq("id", targetId);
    if (updateError) return json(400, { error: updateError.message });

    const { error: banError } = await admin.auth.admin.updateUserById(targetId, {
      ban_duration: "876000h",
    });
    if (banError) return json(400, { error: "De gebruiker is inactief, maar de aanmelding kon niet worden geblokkeerd." });

    await userClient.rpc("record_auth_event", {
      target_id: targetId,
      event_action: "auth_ban",
      event_summary: "Aanmelding geblokkeerd",
    });
    return json(200, { ok: true });
  }

  if (action === "reactivate") {
    const { error: updateError } = await userClient
      .from("profiles")
      .update({ active: true })
      .eq("id", targetId);
    if (updateError) return json(400, { error: updateError.message });

    const { error: banError } = await admin.auth.admin.updateUserById(targetId, {
      ban_duration: "none",
    });
    if (banError) return json(400, { error: "Het account is actief, maar de aanmeldblokkade kon niet worden opgeheven." });

    await userClient.rpc("record_auth_event", {
      target_id: targetId,
      event_action: "auth_unban",
      event_summary: "Aanmelding weer toegestaan",
    });
    return json(200, { ok: true });
  }

  if (action === "reset_password") {
    if (!target.active) {
      return json(400, { error: "Activeer de gebruiker eerst opnieuw. Daarna kun je een resetmail sturen." });
    }

    const recover = await fetch(`${supabaseUrl}/auth/v1/recover`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
      body: JSON.stringify({ email: target.email, redirect_to: redirectTo }),
    });

    if (!recover.ok) {
      return json(400, { error: "De resetmail kon niet worden verstuurd. Controleer de e-mailinstellingen van Supabase." });
    }

    await userClient.rpc("record_auth_event", {
      target_id: targetId,
      event_action: "auth_recovery",
      event_summary: `Wachtwoordreset verstuurd naar ${target.email}`,
    });
    return json(200, { ok: true });
  }

  return json(400, { error: "Onbekende actie." });
});
