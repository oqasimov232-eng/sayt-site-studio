import { describe, expect, it } from "vitest";
import { queryOptions } from "@tanstack/react-query";
import { PageQueryClient } from "./page-query-client";
import { lotteryFundQuery } from "./lottery-data";

// Menu numbers are read again on navigation; only explicit catalog caches are reused.
const newClient = () => new PageQueryClient({
  defaultOptions: { queries: { staleTime: 20_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false, retry: 1 } },
});

describe("menu counter freshness", () => {
  it("reads the latest number again even inside the old default cache window", async () => {
    const client = newClient();
    let calls = 0;
    const counter = queryOptions({ queryKey: ["arena"], queryFn: async () => ++calls });
    expect(await client.ensureQueryData(counter)).toBe(1);
    expect(await client.ensureQueryData(counter)).toBe(2);
    expect(calls).toBe(2);
  });

  it("reads again on every menu open when the loader forces staleTime 0", async () => {
    const client = newClient();
    let calls = 0;
    const counter = queryOptions({ queryKey: ["arena"], queryFn: async () => ++calls });
    expect(await client.ensureQueryData(counter)).toBe(1);
    expect(await client.ensureQueryData({ ...counter, staleTime: 0 })).toBe(2);
    expect(await client.ensureQueryData({ ...counter, staleTime: 0 })).toBe(3);
    expect(calls).toBe(3);
  });

  it("keeps the lottery fund read uncached and keyed for the menu loader", () => {
    expect(lotteryFundQuery.queryKey).toEqual(["lottery-fund"]);
    expect(lotteryFundQuery.staleTime).toBe(0);
  });
});
