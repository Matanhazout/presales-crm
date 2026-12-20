import type { Customer, Profile, Stage } from "@/lib/types";

type Props = {
  action: (form: FormData) => Promise<void>;
  profiles: Profile[];
  stages?: Stage[];
  customer?: Customer;
  defaultOwnerId?: string;
  submitLabel: string;
};

/** Shared create/edit form. `stages` is only passed on create (edits change stage via the stage picker). */
export function CustomerForm({ action, profiles, stages, customer, defaultOwnerId, submitLabel }: Props) {
  const c = customer;
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="שם חברה *" name="company_name" defaultValue={c?.company_name} required />
      <label>
        <span className="label">סוכן אחראי</span>
        <select name="owner_id" defaultValue={c?.owner_id ?? defaultOwnerId} className="input">
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name ?? p.email}
            </option>
          ))}
        </select>
      </label>
      <Field label="איש קשר" name="contact_name" defaultValue={c?.contact_name} />
      <Field label="טלפון" name="contact_phone" type="tel" defaultValue={c?.contact_phone} ltr />
      <Field label="מייל" name="contact_email" type="email" defaultValue={c?.contact_email} ltr />
      <Field label="שווי משוער (₪)" name="estimated_value" type="number" defaultValue={c?.estimated_value} ltr />
      {stages && (
        <label>
          <span className="label">שלב</span>
          <select name="stage_id" defaultValue={1} className="input">
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <Field label="צפי סגירה" name="expected_close" type="date" defaultValue={c?.expected_close} />
      <Field label="הצעד הבא" name="next_step" defaultValue={c?.next_step} />
      <Field label="תאריך לצעד הבא" name="next_step_date" type="date" defaultValue={c?.next_step_date} />
      <label className="sm:col-span-2">
        <span className="label">הערות</span>
        <textarea name="notes" rows={3} defaultValue={c?.notes ?? ""} className="input" />
      </label>
      <div className="sm:col-span-2">
        <button className="btn-primary">{submitLabel}</button>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  defaultValue,
  required,
  ltr,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string | number | null;
  required?: boolean;
  ltr?: boolean;
}) {
  return (
    <label>
      <span className="label">{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        dir={ltr ? "ltr" : undefined}
        defaultValue={defaultValue ?? ""}
        className="input"
      />
    </label>
  );
}
