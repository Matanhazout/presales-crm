import { notFound } from "next/navigation";
import { addActivity, deleteCustomer, updateCustomer } from "@/lib/actions";
import { getProfiles, getSession, getStages } from "@/lib/data";
import { daysSince, fmtDate, fmtDateTime, fmtMoney } from "@/lib/format";
import type { Activity, Customer, StageHistory } from "@/lib/types";
import { CustomerForm } from "@/components/customer-form";
import { StagePicker } from "@/components/stage-picker";

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  const { id } = await params;
  const { supabase, me } = await getSession();

  const [stages, profiles, customerRes, historyRes, activitiesRes] = await Promise.all([
    getStages(),
    getProfiles(),
    supabase.from("customers").select("*").eq("id", id).maybeSingle<Customer>(),
    supabase.from("stage_history").select("*").eq("customer_id", id).order("changed_at", { ascending: false }),
    supabase.from("activities").select("*").eq("customer_id", id).order("created_at", { ascending: false }),
  ]);

  const customer = customerRes.data;
  if (!customer) notFound();
  const history = (historyRes.data ?? []) as StageHistory[];
  const activities = (activitiesRes.data ?? []) as Activity[];

  const stageName = new Map(stages.map((s) => [s.id, s.name]));
  const who = new Map(profiles.map((p) => [p.id, p.full_name ?? p.email]));
  const name = (uid: string | null) => (uid ? who.get(uid) ?? "—" : "מערכת");

  // Timeline: stage changes and notes, newest first.
  const timeline = [
    ...history.map((h) => ({
      key: `h${h.id}`,
      at: h.changed_at,
      by: name(h.changed_by),
      text: h.from_stage
        ? `העביר/ה מ"${stageName.get(h.from_stage)}" ל"${stageName.get(h.to_stage)}"`
        : `נוצר בשלב "${stageName.get(h.to_stage)}"`,
      kind: "stage" as const,
    })),
    ...activities.map((a) => ({
      key: `a${a.id}`,
      at: a.created_at,
      by: name(a.author_id),
      text: a.body,
      kind: "note" as const,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <section className="card space-y-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-2xl font-bold">{customer.company_name}</h1>
          <span className="text-sm text-slate-500">
            {name(customer.owner_id)} · {fmtMoney(customer.estimated_value)} · צפי סגירה {fmtDate(customer.expected_close)}
          </span>
          <span className="ms-auto text-xs text-slate-400">{daysSince(customer.stage_changed_at)} ימים בשלב הנוכחי</span>
        </div>
        <StagePicker customerId={customer.id} stageId={customer.stage_id} stages={stages} />
      </section>

      <div className="grid gap-4 lg:grid-cols-5">
        <section className="card lg:col-span-3">
          <h2 className="mb-3 font-semibold">פרטים</h2>
          <CustomerForm
            action={updateCustomer.bind(null, customer.id)}
            profiles={profiles}
            customer={customer}
            submitLabel="שמור שינויים"
          />
          {me?.role === "admin" && (
            <form action={deleteCustomer.bind(null, customer.id)} className="mt-6 border-t pt-4">
              <button className="text-sm text-red-600 hover:underline">מחק לקוח (מנהל בלבד)</button>
            </form>
          )}
        </section>

        <section className="card lg:col-span-2">
          <h2 className="mb-3 font-semibold">יומן פעילות</h2>
          <form action={addActivity.bind(null, customer.id)} className="mb-4 space-y-2">
            <textarea name="body" rows={2} required placeholder="מה קרה? (שיחה, פגישה, מייל…)" className="input" />
            <button className="btn-secondary">הוסף עדכון</button>
          </form>
          <ol className="space-y-3 border-s-2 border-slate-200 ps-4">
            {timeline.map((t) => (
              <li key={t.key} className="relative">
                <span
                  className={`absolute -start-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full ${t.kind === "stage" ? "bg-indigo-500" : "bg-slate-400"}`}
                />
                <div className="text-xs text-slate-400">
                  {fmtDateTime(t.at)} · {t.by}
                </div>
                <p className={`whitespace-pre-wrap text-sm ${t.kind === "stage" ? "font-medium text-indigo-700" : ""}`}>
                  {t.text}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
