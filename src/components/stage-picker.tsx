"use client";

import { useOptimistic, useTransition } from "react";
import { changeStage } from "@/lib/actions";
import type { Stage } from "@/lib/types";

/** Clickable pipeline path: shows where the deal stands and lets an agent move it. */
export function StagePicker({ customerId, stageId, stages }: { customerId: string; stageId: number; stages: Stage[] }) {
  const [pending, startTransition] = useTransition();
  const [current, setCurrent] = useOptimistic(stageId);

  return (
    <div className={`flex flex-wrap gap-1.5 ${pending ? "opacity-60" : ""}`}>
      {stages.map((s) => {
        const active = s.id === current;
        const passed = !s.is_closed && s.id < current;
        return (
          <button
            key={s.id}
            type="button"
            disabled={pending || active}
            onClick={() =>
              startTransition(async () => {
                setCurrent(s.id);
                await changeStage(customerId, s.id);
              })
            }
            className="rounded-full border px-3 py-1 text-xs font-medium transition"
            style={
              active
                ? { background: s.color, borderColor: s.color, color: "white" }
                : passed
                  ? { borderColor: s.color, color: s.color }
                  : { borderColor: "#cbd5e1", color: "#64748b" }
            }
          >
            {passed && "✓ "}
            {s.name}
          </button>
        );
      })}
    </div>
  );
}
