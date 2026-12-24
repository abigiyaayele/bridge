// Vercel serverless function: tells the admins about a new search request by
// email (Resend), Telegram and WhatsApp. Each channel is skipped until its keys
// are added in Vercel. The website calls this right after a request is saved.
//
// The alert holds only the requester's name and who they are looking for, plus
// a link to the admin dashboard. Every other detail stays in the database.

import { createClient } from "@supabase/supabase-js";

const env = (name: string) => process.env[name]?.trim() || "";
const list = (name: string) => env(name).split(",").map((s) => s.trim()).filter(Boolean);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request): Promise<Response> {
  const supabaseUrl = env("SUPABASE_URL") || env("VITE_SUPABASE_URL");
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json(500, { error: "Supabase is not configured on the server." });

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  let requestId = "";
  try {
    requestId = String((await request.json()).requestId || "");
  } catch {
    /* handled below */
  }
  if (!token || !UUID.test(requestId)) return json(400, { error: "Bad request." });

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) return json(401, { error: "Not signed in." });

  // Claim the request so each one is announced only once, even if this is
  // called twice. Only the person who sent it can trigger the alert.
  const { data: row, error } = await admin
    .from("search_requests")
    .update({ notified_at: new Date().toISOString() })
    .eq("id", requestId)
    .eq("user_id", userData.user.id)
    .is("notified_at", null)
    .select("id, requester_name, sought_name, relationship")
    .maybeSingle();
  if (error) return json(500, { error: "Could not load the request." });
  if (!row) return json(200, { sent: [], note: "Already announced or not found." });

  const siteUrl = (env("SITE_URL") || new URL(request.url).origin).replace(/\/$/, "");
  const dashboardUrl = `${siteUrl}/?page=admin`;
  const lookingFor = [row.sought_name, row.relationship && `(${row.relationship})`].filter(Boolean).join(" ");
  const summary =
    `New Find My Family request from ${row.requester_name}` +
    (lookingFor ? `, looking for ${lookingFor}` : "") +
    ".";

  const channels: Record<string, () => Promise<void>> = {};

  const adminEmails = list("ADMIN_EMAILS");
  if (env("RESEND_API_KEY") && adminEmails.length) {
    channels.email = () =>
      send("https://api.resend.com/emails", {
        headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}` },
        body: {
          from: env("NOTIFY_EMAIL_FROM") || "The Bridge <onboarding@resend.dev>",
          to: adminEmails,
          subject: `New Find My Family request: ${row.requester_name}`,
          text: `${summary}\n\nOpen the admin dashboard to see the details and files:\n${dashboardUrl}`,
          html:
            `<p>${escapeHtml(summary)}</p>` +
            `<p><a href="${escapeHtml(dashboardUrl)}">Open the admin dashboard</a> to see the details and files.</p>`,
        },
      });
  }

  const telegramChats = list("TELEGRAM_CHAT_IDS");
  if (env("TELEGRAM_BOT_TOKEN") && telegramChats.length) {
    channels.telegram = async () => {
      for (const chat_id of telegramChats) {
        await send(`https://api.telegram.org/bot${env("TELEGRAM_BOT_TOKEN")}/sendMessage`, {
          body: { chat_id, text: `${summary}\n\n${dashboardUrl}`, disable_web_page_preview: true },
        });
      }
    };
  }

  const whatsappTo = list("WHATSAPP_ADMIN_NUMBERS");
  if (env("WHATSAPP_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID") && whatsappTo.length) {
    // WhatsApp only lets a business start a conversation with an approved
    // template. The template's body should have one variable, {{1}}, which is
    // filled with the requester's name.
    channels.whatsapp = async () => {
      for (const to of whatsappTo) {
        await send(`https://graph.facebook.com/v21.0/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, {
          headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}` },
          body: {
            messaging_product: "whatsapp",
            to: to.replace(/[^\d]/g, ""),
            type: "template",
            template: {
              name: env("WHATSAPP_TEMPLATE") || "new_search_request",
              language: { code: env("WHATSAPP_TEMPLATE_LANG") || "en" },
              components: [{ type: "body", parameters: [{ type: "text", text: row.requester_name.slice(0, 60) }] }],
            },
          },
        });
      }
    };
  }

  const names = Object.keys(channels);
  const results = await Promise.allSettled(names.map((name) => channels[name]()));
  const failed = names.filter((_, i) => results[i].status === "rejected");
  results.forEach((r, i) => {
    if (r.status === "rejected") console.error(`notify: ${names[i]} failed:`, r.reason);
  });
  return json(200, { sent: names.filter((n) => !failed.includes(n)), failed });
}

async function send(url: string, opts: { body: unknown; headers?: Record<string, string> }) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...opts.headers },
    body: JSON.stringify(opts.body),
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
