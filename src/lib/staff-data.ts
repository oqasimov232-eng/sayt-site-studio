import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type StaffMember = { id: string; login: string; side: string; level: number; role: string };
export const myRolesQuery = (userId: string) => queryOptions({
  queryKey: ["my-roles", userId], staleTime: 5 * 60_000,
  queryFn: async (): Promise<string[]> => {
    const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    if (error) throw error;
    return (data ?? []).map(r => String(r.role));
  },
});
export const staffListQuery = queryOptions({
  queryKey: ["staff-list"], staleTime: 60_000,
  queryFn: async (): Promise<StaffMember[]> => {
    const { data, error } = await supabase.rpc("staff_list");
    if (error) throw error;
    return (data ?? []) as unknown as StaffMember[];
  },
});
