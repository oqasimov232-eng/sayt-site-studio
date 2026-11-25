import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readLottery } from "./lottery.functions";
export const lotteryQuery = (id: string, page = 1) => queryOptions({ queryKey: ["lottery", id, page], queryFn: () => readLottery({ data: { page } }), staleTime: 0 });
export const lotteryFundQuery = queryOptions({ queryKey: ["lottery-fund"], queryFn: async () => {
  const { data, error } = await supabase.from("lottery_rounds").select("fund").eq("status", "open").maybeSingle();
  if (error) throw error;
  return data?.fund ?? 0;
}, staleTime: 0 });