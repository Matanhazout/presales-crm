import "server-only";
import * as webpush from "web-push";
import { createServiceClient } from "@/lib/supabase/server";

let configured = false;
function configure() {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", pub, priv);
  configured = true;
  return true;
}

type Payload = { title: string; body: string; url?: string; tag?: string };

/**
 * Sends a push to subscribed agents: everyone except `exclude`, or only `only`.
 * Removes subscriptions the push service reports as gone.
 */
export async function notify(payload: Payload, target: { exclude?: string; only?: string } = {}) {
  if (!configure()) return;
  const admin = createServiceClient();
  let query = admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth");
  if (target.exclude) query = query.neq("user_id", target.exclude);
  if (target.only) query = query.eq("user_id", target.only);
  const { data: subs } = await query;
  if (!subs?.length) return;

  const body = JSON.stringify(payload);
  const dead: number[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          body,
          { TTL: 60 * 60 * 24 },
        );
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) dead.push(s.id);
        else console.error("push failed", status);
      }
    }),
  );
  if (dead.length) await admin.from("push_subscriptions").delete().in("id", dead);
}
