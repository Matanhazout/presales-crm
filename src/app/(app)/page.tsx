import { getProfiles, getSession, getStages } from "@/lib/data";
import type { Customer } from "@/lib/types";
import { Board } from "@/components/board";

export default async function BoardPage() {
  const { supabase, user } = await getSession();
  const [stages, profiles, { data: customers }] = await Promise.all([
    getStages(),
    getProfiles(),
    supabase.from("customers").select("*").order("updated_at", { ascending: false }),
  ]);

  return (
    <Board
      stages={stages}
      profiles={profiles}
      customers={(customers ?? []) as Customer[]}
      currentUserId={user.id}
    />
  );
}
