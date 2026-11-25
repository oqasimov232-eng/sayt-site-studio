import { describe, expect, it } from "vitest";
import { queryOptions } from "@tanstack/react-query";
import { PageQueryClient } from "./page-query-client";
import { lotteryFundQuery } from "./lottery-data";

// The page client keeps menu numbers uncached only when the loader asks for it.
const newClient = () => new PageQueryClient({
  defaultOptions: { queries: { staleTime: 20_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false, retry: 1 } },
});

describe("menu counter freshness", () => {
  it("reuses the cached number while the page default staleTime applies", async () => {
    const client = newClient();
    let calls = 0;
    const counter = queryOptions({ queryKey: ["arena"], queryFn: async () => ++calls });
    expect(await client.ensureQueryData(counter)).toBe(1);
    expect(await client.ensureQueryData(counter)).toBe(1);
    expect(calls).toBe(1);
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
