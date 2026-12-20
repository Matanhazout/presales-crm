import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Stage } from "@/lib/types";

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("*").eq("id", data.user.id).single<Profile>();
  return { supabase, user: data.user, me };
});

export const getStages = cache(async () => {
  const { supabase } = await getSession();
  const { data } = await supabase.from("pipeline_stages").select("*").order("id");
  return (data ?? []) as Stage[];
});

export const getProfiles = cache(async () => {
  const { supabase } = await getSession();
  const { data } = await supabase.from("profiles").select("*").order("full_name");
  return (data ?? []) as Profile[];
});
