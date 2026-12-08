
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-ze-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ ok: false, error: "POST only" }, 405);
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const cronSecret = Deno.env.get("ZE_AI_CRON_SECRET") || "";

  if (!url || !serviceKey) {
    return json({ ok: false, error: "Server configuration missing" }, 500);
  }

  const db = createClient(url, serviceKey);

  try {
    // Authorize either a scheduled server request or an admin.
    const suppliedSecret = req.headers.get("x-ze-cron-secret") || "";
    let authorized = !!cronSecret && suppliedSecret === cronSecret;

    if (!authorized) {
      const authHeader = req.headers.get("Authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");

      if (!token || !anonKey) {
        return json({ ok: false, error: "Unauthorized" }, 401);
      }

      const authClient = createClient(url, anonKey);
      const { data: authData, error: authError } =
        await authClient.auth.getUser(token);

      if (authError || !authData.user) {
        return json({ ok: false, error: "Invalid session" }, 401);
      }

      const { data: admin, error: adminError } = await db
        .from("admins")
        .select("user_id")
        .eq("user_id", authData.user.id)
        .eq("role", "admin")
        .maybeSingle();

      if (adminError || !admin) {
        return json({ ok: false, error: "Admin access required" }, 403);
      }

      authorized = true;
    }

    if (!authorized) {
      return json({ ok: false, error: "Unauthorized" }, 401);
    }

    const { data: task, error: taskError } = await db
      .from("ze_ai_tasks")
      .insert({
        task_type: "daily_scan",
        title: "ZE ZERO AI MANAGER - Site Scan",
        description: "Automatic read-only scan of game data",
        status: "running",
        priority: "normal",
      })
      .select("id")
      .single();

    if (taskError || !task) throw taskError || new Error("Task creation failed");

    const findings: Array<Record<string, unknown>> = [];
    let scanned = 0;
    let offset = 0;
    const pageSize = 500;

    const addFinding = (
      category: string,
      severity: "info" | "warning" | "critical",
      title: string,
      description: string,
      entityId: string,
      details: Record<string, unknown> = {},
    ) => {
      findings.push({
        task_id: task.id,
        category,
        severity,
        title,
        description,
        entity_type: "item",
        entity_id: entityId,
        details,
      });
    };

    while (true) {
      const { data: items, error } = await db
        .from("items")
        .select("id, data")
        .range(offset, offset + pageSize - 1);

      if (error) throw error;
      if (!items || items.length === 0) break;

      for (const item of items) {
        scanned++;
        const record = item.data;
        const urlFields: Array<{ key: string; value: string }> = [];
        const titleFields: string[] = [];

        const walk = (value: unknown, path = "") => {
          if (!value || typeof value !== "object") return;

          if (Array.isArray(value)) {
            value.forEach((entry, index) => walk(entry, `${path}[${index}]`));
            return;
          }

          for (const [key, child] of Object.entries(
            value as Record<string, unknown>,
          )) {
            const currentPath = path ? `${path}.${key}` : key;

            if (typeof child === "string") {
              if (/(title|name|game_name)/i.test(key) && child.trim()) {
                titleFields.push(child.trim());
              }

              if (/(url|link|download|direct|update|patch|mirror)/i.test(key)
                  && child.trim()) {
                urlFields.push({ key: currentPath, value: child.trim() });
              }
            } else if (child && typeof child === "object") {
              walk(child, currentPath);
            }
          }
        };

        walk(record);

        if (titleFields.length === 0) {
          addFinding(
            "game_data",
            "warning",
            "Possible missing game name",
            "No recognizable non-empty title or name field was found.",
            String(item.id),
          );
        }

        for (const field of urlFields) {
          try {
            const parsed = new URL(field.value);
            if (!["http:", "https:"].includes(parsed.protocol)) {
              throw new Error("Unsupported protocol");
            }
          } catch {
            addFinding(
              "links",
              "warning",
              "Invalid link format",
              "A field that appears to contain a link is not a valid HTTP or HTTPS URL.",
              String(item.id),
              { field: field.key },
            );
          }
        }
      }

      if (items.length < pageSize) break;
      offset += pageSize;
    }

    // Save findings in batches.
    for (let i = 0; i < findings.length; i += 100) {
      const batch = findings.slice(i, i + 100);
      const { error } = await db.from("ze_ai_scan_results").insert(batch);
      if (error) throw error;
    }

    const summary = {
      scanned_items: scanned,
      findings: findings.length,
      scan_type: "read_only",
      note: "Links were checked for URL format only, not live availability.",
    };

    const { error: finishError } = await db
      .from("ze_ai_tasks")
      .update({
        status: "completed",
        result: summary,
        completed_at: new Date().toISOString(),
      })
      .eq("id", task.id);

    if (finishError) throw finishError;

    await db.from("ze_ai_audit_log").insert({
      task_id: task.id,
      action: "daily_scan_completed",
      entity_type: "site",
      details: summary,
    });

    return json({ ok: true, task_id: task.id, ...summary });
  } catch (error) {
    console.error("ZE AI Manager error:", error);
    return json({
      ok: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }, 500);
  }
});
