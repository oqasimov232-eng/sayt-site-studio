export const loginEmail = (l: string) =>
  `${l.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, (c) => "x" + c.charCodeAt(0))}@qanli.local`;

export async function resolveLoginEmail(login: string) {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data, error } = await supabase.rpc("resolve_login", { _login: login.trim() });
  if (error) throw new Error("Giriş yoxlanılmadı. Yenidən cəhd edin.");
  return loginEmail(data ?? login);
}
