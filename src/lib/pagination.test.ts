import { describe, expect, it } from "vitest";
import { paginationNumbers } from "./pagination";
import { PAGE_SIZE, pageSlice } from "../components/list-pager";

describe("pagination", () => {
  it("shows ten online players before moving the rest to another page", () => {
    const players = Array.from({ length: 11 }, (_, i) => `Nik${i + 1}`);
    expect(pageSlice(players, 0)).toEqual(["Nik1", "Nik2", "Nik3", "Nik4", "Nik5", "Nik6", "Nik7", "Nik8", "Nik9", "Nik10"]);
    expect(pageSlice(players, 1)).toEqual(["Nik11"]);
  });
  it("keeps the first three and last three page numbers", () => {
    expect(paginationNumbers(1, 20)).toEqual([1, 2, 3, 18, 19, 20]);
  });
  it("keeps the current middle page reachable", () => {
    expect(paginationNumbers(10, 20)).toEqual([1, 2, 3, 9, 10, 11, 18, 19, 20]);
  });
  it("does not duplicate numbers in short lists", () => {
    expect(paginationNumbers(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });
  it("retains ten entries per auction and send page", () => {
    const rows = Array.from({ length: 25 }, (_, i) => i + 1);
    expect(PAGE_SIZE).toBe(10);
    expect(pageSlice(rows, 1)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(pageSlice(rows, 2)).toEqual([21, 22, 23, 24, 25]);
  });
});