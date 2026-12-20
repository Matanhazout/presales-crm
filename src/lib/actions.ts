"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { notify } from "@/lib/push";

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, user: data.user };
}

function str(form: FormData, key: string) {
  const v = form.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

function customerFields(form: FormData) {
  const value = str(form, "estimated_value");
  return {
    company_name: str(form, "company_name") ?? "",
    contact_name: str(form, "contact_name"),
    contact_email: str(form, "contact_email"),
    contact_phone: str(form, "contact_phone"),
    owner_id: str(form, "owner_id"),
    estimated_value: value ? Number(value) : null,
    expected_close: str(form, "expected_close"),
    next_step: str(form, "next_step"),
    next_step_date: str(form, "next_step_date"),
    notes: str(form, "notes"),
  };
}

export async function createCustomer(form: FormData) {
  const { supabase, user } = await requireUser();
  const fields = customerFields(form);
  if (!fields.company_name) throw new Error("שם חברה חובה");
  const stage_id = Number(str(form, "stage_id") ?? 1);

  const { data, error } = await supabase
    .from("customers")
    .insert({ ...fields, stage_id, owner_id: fields.owner_id ?? user.id })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  revalidatePath("/");
  redirect(`/customers/${data.id}`);
}

export async function updateCustomer(id: string, form: FormData) {
  const { supabase } = await requireUser();
  const fields = customerFields(form);
  if (!fields.company_name) throw new Error("שם חברה חובה");
  const { error } = await supabase.from("customers").update(fields).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/customers/${id}`);
  revalidatePath("/");
}

export async function changeStage(id: string, stageId: number) {
  const { supabase, user } = await requireUser();

  const { data: before } = await supabase.from("customers").select("stage_id").eq("id", id).single();
  if (!before || before.stage_id === stageId) return;

  const { data: updated, error } = await supabase
    .from("customers")
    .update({ stage_id: stageId })
    .eq("id", id)
    .select("company_name, pipeline_stages(name)")
    .single();
  if (error) throw new Error(error.message);

  const { data: me } = await supabase.from("profiles").select("full_name, email").eq("id", user.id).single();
  const stage = updated.pipeline_stages as unknown as { name: string } | null;

  // Send notifications after the response, so the UI stays fast.
  after(() =>
    notify(
      {
        title: `${updated.company_name}: ${stage?.name ?? ""}`,
        body: `${me?.full_name ?? me?.email ?? "סוכן"} עדכן/ה סטטוס`,
        url: `/customers/${id}`,
        tag: `customer-${id}`,
      },
      { exclude: user.id },
    ),
  );

  revalidatePath(`/customers/${id}`);
  revalidatePath("/");
}

export async function addActivity(customerId: string, form: FormData) {
  const { supabase, user } = await requireUser();
  const body = str(form, "body");
  if (!body) return;
  const { error } = await supabase
    .from("activities")
    .insert({ customer_id: customerId, body, author_id: user.id });
  if (error) throw new Error(error.message);
  // Touch the deal so it does not look stale.
  await supabase.from("customers").update({ updated_at: new Date().toISOString() }).eq("id", customerId);
  revalidatePath(`/customers/${customerId}`);
}

export async function deleteCustomer(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("customers").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/");
  redirect("/");
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("push_subscriptions").upsert(
    { user_id: user.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    { onConflict: "endpoint" },
  );
  if (error) throw new Error(error.message);
}

export async function removePushSubscription(endpoint: string) {
  const { supabase } = await requireUser();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
}

export async function sendTestPush() {
  const { user } = await requireUser();
  await notify({ title: "Presales CRM", body: "התראות פעילות במכשיר הזה ✓", url: "/settings" }, { only: user.id });
}

export async function inviteAgent(form: FormData) {
  const { supabase, user } = await requireUser();
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "admin") throw new Error("רק מנהל יכול להזמין סוכנים");

  const email = str(form, "email")?.toLowerCase();
  const full_name = str(form, "full_name");
  if (!email) throw new Error("מייל חובה");

  const admin = createServiceClient();
  const { error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name },
  });
  if (error) throw new Error(error.message);
  revalidatePath("/settings");
}
