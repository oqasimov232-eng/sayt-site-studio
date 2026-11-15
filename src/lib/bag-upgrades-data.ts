import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { readBagUpgrade } from "./bag-upgrades.functions";
import { activeBagCapacity } from "./bag-rules";

export const bagUpgradeQuery = (userId: string) => queryOptions({
  queryKey: ["bag-upgrade", userId],
  queryFn: () => readBagUpgrade(),
  staleTime: 5000,
  refetchInterval: 30000,
});

export function useBagUpgrade(userId: string) {
  const { data, dataUpdatedAt } = useSuspenseQuery(bagUpgradeQuery(userId));
  const [clock, setClock] = useState({ version: dataUpdatedAt, now: data.server_now });
  useEffect(() => {
    const start = performance.now();
    setClock({ version: dataUpdatedAt, now: data.server_now });
    const timer = setInterval(() => setClock({ version: dataUpdatedAt, now: data.server_now + performance.now() - start }), 1000);
    return () => clearInterval(timer);
  }, [data.server_now, dataUpdatedAt]);
  const now = clock.version === dataUpdatedAt ? clock.now : data.server_now;
  return { ...data, capacity: activeBagCapacity(data, now), now };
}