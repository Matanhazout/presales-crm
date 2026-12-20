import { createCustomer } from "@/lib/actions";
import { getProfiles, getSession, getStages } from "@/lib/data";
import { CustomerForm } from "@/components/customer-form";

export default async function NewCustomerPage() {
  const [{ user }, profiles, stages] = await Promise.all([getSession(), getProfiles(), getStages()]);
  return (
    <div className="card mx-auto max-w-3xl">
      <h1 className="mb-4 text-xl font-bold">לקוח חדש</h1>
      <CustomerForm
        action={createCustomer}
        profiles={profiles}
        stages={stages}
        defaultOwnerId={user.id}
        submitLabel="צור לקוח"
      />
    </div>
  );
}
