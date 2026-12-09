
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
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });

const PAGE_SIZE = 500;

type Finding = Record<string, unknown>;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ ok: false, error: "POST only" }, 405);
  }

  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const cronSecret = Deno.env.get("ZE_AI_CRON_SECRET") || "";

  if (!url || !serviceKey) {
    return json({ ok: false, error: "Server configuration missing" }, 500);
  }

  const db = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  let taskId: string | null = null;

  try {
    // Admin or scheduled server authorization.
    const suppliedSecret = req.headers.get("x-ze-cron-secret") || "";
    let authorized = !!cronSecret && suppliedSecret === cronSecret;

    if (!authorized) {
      const authHeader = req.headers.get("Authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();

      if (!token || !anonKey) {
        return json({ ok: false, error: "Unauthorized" }, 401);
      }

      const authClient = createClient(url, anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });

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

    // Create the scan task.
    const startedAt = new Date().toISOString();

    const { data: task, error: taskError } = await db
      .from("ze_ai_tasks")
      .insert({
        task_type: "daily_scan",
        title: "ZE ZERO AI MANAGER - Site Scan",
        description:
          "Read-only scan of game data and saved link-check results",
        status: "running",
        priority: "normal",
        started_at: startedAt,
      })
      .select("id")
      .single();

    if (taskError || !task) {
      throw taskError || new Error("Task creation failed");
    }

    taskId = task.id;

    const findings: Finding[] = [];
    const findingKeys = new Set<string>();

    let scannedItems = 0;
    let offset = 0;

    const addFinding = (
      category: string,
      severity: "info" | "warning" | "critical",
      title: string,
      description: string,
      entityId: string,
      details: Record<string, unknown> = {},
    ) => {
      const key = [
        category,
        entityId,
        title,
        String(details.field || ""),
        String(details.url || ""),
      ].join("|");

      if (findingKeys.has(key)) return;
      findingKeys.add(key);

      findings.push({
        task_id: taskId,
        category,
        severity,
        title,
        description,
        entity_type: "item",
        entity_id: entityId,
        details,
      });
    };

    // --------------------------------------------------
    // 1. Scan game data. This section does not edit items.
    // --------------------------------------------------

    while (true) {
      const { data: items, error } = await db
        .from("items")
        .select("id, data")
        .order("id", { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) throw error;
      if (!items || items.length === 0) break;

      for (const item of items) {
        scannedItems++;

        const record = item.data;
        const titleFields: string[] = [];
        const urlFields: Array<{ key: string; value: string }> = [];

        const walk = (value: unknown, path = ""): void => {
          if (!value || typeof value !== "object") return;

          if (Array.isArray(value)) {
            value.forEach((entry, index) => {
              walk(entry, `${path}[${index}]`);
            });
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

              if (
                /(url|link|download|direct|update|patch|mirror)/i.test(key) &&
                child.trim()
              ) {
                urlFields.push({
                  key: currentPath,
                  value: child.trim(),
                });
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

      if (items.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }

    // --------------------------------------------------
    // 2. Read the results produced by check-links.
    //    This function does not perform link checks itself.
    // --------------------------------------------------

    let linkOffset = 0;

    const linkSummary = {
      total_checked: 0,
      ok: 0,
      broken: 0,
      unverified: 0,
      other: 0,
    };

    let latestLinkCheck: string | null = null;

    while (true) {
      const { data: linkRows, error: linkError } = await db
        .from("link_checks")
        .select(
          "item_id, game, field, label, url, status, http_status, reason, kind, checked_at",
        )
        .order("id", { ascending: true })
        .range(linkOffset, linkOffset + 999);

      if (linkError) {
        throw new Error(
          "Could not read link_checks: " + linkError.message,
        );
      }

      if (!linkRows || linkRows.length === 0) break;

      for (const link of linkRows) {
        linkSummary.total_checked++;

        const status = String(link.status || "").toLowerCase();
        const reason = String(link.reason || "unknown");
        const itemId = String(link.item_id || "");
        const game = String(link.game || "Unknown game");
        const checkedAt = String(link.checked_at || "");

        if (checkedAt && (!latestLinkCheck || checkedAt > latestLinkCheck)) {
          latestLinkCheck = checkedAt;
        }

        if (status === "ok") {
          linkSummary.ok++;
          continue;
        }

        if (status === "broken") {
          linkSummary.broken++;

          addFinding(
            "links",
            "warning",
            "Broken download link",
            `The link checker marked this link as broken. Reason: ${reason}.`,
            itemId,
            {
              game,
              field: link.field,
              label: link.label,
              url: link.url,
              status,
              http_status: link.http_status,
              reason,
              kind: link.kind,
              checked_at: checkedAt,
              requires_approval_before_any_change: true,
            },
          );

          continue;
        }

        if (status === "unverified") {
          linkSummary.unverified++;

          addFinding(
            "links",
            "info",
            "Link needs manual verification",
            `The link checker could not confirm this link. It is not automatically considered broken. Reason: ${reason}.`,
            itemId,
            {
              game,
              field: link.field,
              label: link.label,
              url: link.url,
              status,
              http_status: link.http_status,
              reason,
              kind: link.kind,
              checked_at: checkedAt,
              requires_manual_review: true,
            },
          );

          continue;
        }

        linkSummary.other++;
      }

      if (linkRows.length < 1000) break;
      linkOffset += 1000;
    }

    // --------------------------------------------------
    // 3. Save findings in batches.
    // --------------------------------------------------

    for (let i = 0; i < findings.length; i += 100) {
      const batch = findings.slice(i, i + 100);

      const { error } = await db
        .from("ze_ai_scan_results")
        .insert(batch);

      if (error) throw error;
    }

    // --------------------------------------------------
    // 4. Complete the task and record the audit entry.
    // --------------------------------------------------

    const summary = {
      scanned_items: scannedItems,
      findings: findings.length,
      link_checks: linkSummary,
      latest_link_check: latestLinkCheck,
      scan_type: "read_only",
      actions_taken: 0,
      note:
        "The manager reads saved check-links results only. " +
        "It does not modify games or links. " +
        "Unverified links are not treated as broken.",
    };

    const completedAt = new Date().toISOString();

    const { error: finishError } = await db
      .from("ze_ai_tasks")
      .update({
        status: "completed",
        result: summary,
        completed_at: completedAt,
      })
      .eq("id", taskId);

    if (finishError) throw finishError;

    const { error: auditError } = await db
      .from("ze_ai_audit_log")
      .insert({
        task_id: taskId,
        action: "daily_scan_completed",
        entity_type: "site",
        details: summary,
      });

    if (auditError) {
      console.error("Audit log error:", auditError);
    }

    return json({
      ok: true,
      task_id: taskId,
      ...summary,
    });
  } catch (error) {
    console.error("ZE AI Manager error:", error);

    if (taskId) {
      const { error: updateError } = await db
        .from("ze_ai_tasks")
        .update({
          status: "failed",
          result: {
            error:
              error instanceof Error ? error.message : "Unknown error",
          },
          completed_at: new Date().toISOString(),
        })
        .eq("id", taskId);

      if (updateError) {
        console.error("Could not mark task as failed:", updateError);
      }
    }

    return json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Unknown error",
        task_id: taskId,
      },
      500,
    );
  }
});
