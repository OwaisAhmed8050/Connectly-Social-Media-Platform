import { supabase } from "./supabase.js";

export async function ensureProfileName(user) {
  const fullName = user?.user_metadata?.full_name?.trim();

  if (!user?.id || !fullName) return;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) throw profileError;
  if (profile?.full_name?.trim()) return;

  if (profile) {
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName })
      .eq("id", user.id);

    if (error) throw error;
    return;
  }

  const { error } = await supabase
    .from("profiles")
    .upsert(
      { id: user.id, full_name: fullName },
      { onConflict: "id", ignoreDuplicates: true }
    );

  if (error) throw error;
}
