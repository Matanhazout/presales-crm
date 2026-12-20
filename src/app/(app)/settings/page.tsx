import { inviteAgent } from "@/lib/actions";
import { getProfiles, getSession } from "@/lib/data";
import { PushManager } from "@/components/push-manager";

export default async function SettingsPage() {
  const [{ me }, profiles] = await Promise.all([getSession(), getProfiles()]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <section className="card">
        <h2 className="mb-3 font-semibold">התראות לטלפון</h2>
        <PushManager />
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">צוות</h2>
        <ul className="divide-y text-sm">
          {profiles.map((p) => (
            <li key={p.id} className="flex justify-between py-2">
              <span>{p.full_name ?? "—"}</span>
              <span dir="ltr" className="text-slate-500">
                {p.email}
              </span>
              <span className="text-xs text-slate-400">{p.role === "admin" ? "מנהל" : "סוכן"}</span>
            </li>
          ))}
        </ul>

        {me?.role === "admin" && (
          <form action={inviteAgent} className="mt-4 flex flex-wrap items-end gap-2 border-t pt-4">
            <label className="flex-1">
              <span className="label">שם</span>
              <input name="full_name" className="input" />
            </label>
            <label className="flex-1">
              <span className="label">מייל</span>
              <input name="email" type="email" required dir="ltr" className="input" />
            </label>
            <button className="btn-primary">הוסף סוכן</button>
          </form>
        )}
      </section>
    </div>
  );
}
