"use client";

import Link from "next/link";
import { useEffect, useMemo, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { changeStage } from "@/lib/actions";
import { daysSince, fmtDate, fmtMoney, isOverdue, STALE_DAYS } from "@/lib/format";
import type { Customer, Profile, Stage } from "@/lib/types";

type Props = {
  stages: Stage[];
  profiles: Profile[];
  customers: Customer[];
  currentUserId: string;
};

export function Board({ stages, profiles, customers, currentUserId }: Props) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [owner, setOwner] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);

  const [items, moveOptimistic] = useOptimistic(
    customers,
    (state, { id, stageId }: { id: string; stageId: number }) =>
      state.map((c) => (c.id === id ? { ...c, stage_id: stageId, stage_changed_at: new Date().toISOString() } : c)),
  );

  // Live board: any agent's change refreshes everyone's view.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("customers-board")
      .on("postgres_changes", { event: "*", schema: "public", table: "customers" }, () => router.refresh())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [router]);

  const profileName = useMemo(() => {
    const m = new Map(profiles.map((p) => [p.id, p.full_name ?? p.email]));
    return (id: string | null) => (id ? m.get(id) ?? "—" : "לא משויך");
  }, [profiles]);

  const filtered = items.filter((c) => {
    if (owner === "me" && c.owner_id !== currentUserId) return false;
    if (owner !== "all" && owner !== "me" && c.owner_id !== owner) return false;
    if (search) {
      const q = search.toLowerCase();
      const hay = `${c.company_name} ${c.contact_name ?? ""} ${c.contact_email ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const openStageIds = new Set(stages.filter((s) => !s.is_closed).map((s) => s.id));
  const open = filtered.filter((c) => openStageIds.has(c.stage_id));
  const stale = open.filter((c) => daysSince(c.stage_changed_at) >= STALE_DAYS);
  const overdue = open.filter((c) => isOverdue(c.next_step_date));
  const pipelineValue = open.reduce((s, c) => s + (Number(c.estimated_value) || 0), 0);
  const wonStage = stages.find((s) => s.is_closed && s.name.includes("זכייה"));
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const wonThisMonth = filtered.filter((c) => c.stage_id === wonStage?.id && c.stage_changed_at >= monthStart);

  const visibleStages = showClosed ? stages : stages.filter((s) => !s.is_closed);

  function move(id: string, stageId: number) {
    startTransition(async () => {
      moveOptimistic({ id, stageId });
      await changeStage(id, stageId);
    });
  }

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="עסקאות פתוחות" value={open.length} />
        <Kpi label="שווי Pipeline" value={fmtMoney(pipelineValue)} />
        <Kpi label="נסגרו החודש" value={wonThisMonth.length} tone="good" />
        <Kpi label={`תקועות ${STALE_DAYS}+ ימים`} value={stale.length} tone={stale.length ? "warn" : undefined} />
        <Kpi label="צעד הבא באיחור" value={overdue.length} tone={overdue.length ? "bad" : undefined} />
      </section>

      <section className="flex flex-wrap items-center gap-3">
        <input
          placeholder="חיפוש לקוח…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input max-w-xs"
        />
        <select value={owner} onChange={(e) => setOwner(e.target.value)} className="input max-w-[200px]">
          <option value="all">כל הסוכנים</option>
          <option value="me">הלקוחות שלי</option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name ?? p.email}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
          הצג סגורים
        </label>
        <Link href="/customers/new" className="btn-primary ms-auto">
          + לקוח חדש
        </Link>
      </section>

      <section className="flex gap-3 overflow-x-auto pb-4">
        {visibleStages.map((stage) => {
          const col = filtered.filter((c) => c.stage_id === stage.id);
          const sum = col.reduce((s, c) => s + (Number(c.estimated_value) || 0), 0);
          return (
            <div
              key={stage.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragId) move(dragId, stage.id);
                setDragId(null);
              }}
              className="flex w-72 shrink-0 flex-col rounded-xl bg-slate-100 p-2"
            >
              <div className="mb-2 flex items-center gap-2 px-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: stage.color }} />
                <h2 className="text-sm font-semibold">{stage.name}</h2>
                <span className="ms-auto text-xs text-slate-500">
                  {col.length} · {fmtMoney(sum)}
                </span>
              </div>
              <div className="flex min-h-24 flex-col gap-2">
                {col.map((c) => {
                  const days = daysSince(c.stage_changed_at);
                  const isStale = !stage.is_closed && days >= STALE_DAYS;
                  const late = !stage.is_closed && isOverdue(c.next_step_date);
                  return (
                    <article
                      key={c.id}
                      draggable
                      onDragStart={() => setDragId(c.id)}
                      className="card cursor-grab space-y-1 p-3 active:cursor-grabbing"
                      style={{ borderInlineStartWidth: 4, borderInlineStartColor: stage.color }}
                    >
                      <Link href={`/customers/${c.id}`} className="block font-semibold hover:text-indigo-600">
                        {c.company_name}
                      </Link>
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>{profileName(c.owner_id)}</span>
                        <span>{fmtMoney(c.estimated_value)}</span>
                      </div>
                      {c.next_step && (
                        <p className={`text-xs ${late ? "font-semibold text-red-600" : "text-slate-600"}`}>
                          ← {c.next_step} {c.next_step_date && `(${fmtDate(c.next_step_date)})`}
                        </p>
                      )}
                      <div className="flex items-center gap-2 pt-1">
                        <span className={`text-[11px] ${isStale ? "rounded bg-amber-100 px-1.5 text-amber-800" : "text-slate-400"}`}>
                          {days} ימים בשלב
                        </span>
                        {/* Mobile-friendly stage change (drag & drop does not work on touch). */}
                        <select
                          aria-label="שנה שלב"
                          value={c.stage_id}
                          onChange={(e) => move(c.id, Number(e.target.value))}
                          className="ms-auto rounded border border-slate-200 bg-white px-1 text-[11px]"
                        >
                          {stages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string | number; tone?: "good" | "warn" | "bad" }) {
  const color =
    tone === "good" ? "text-green-700" : tone === "warn" ? "text-amber-600" : tone === "bad" ? "text-red-600" : "";
  return (
    <div className="card">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${color}`}>{value}</div>
    </div>
  );
}
