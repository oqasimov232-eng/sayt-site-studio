import { describe, expect, it } from "vitest";
import { mobConfirmationResponseSchema } from "@/lib/mob-confirmation.functions";

describe("mob confirmation response privacy", () => {
  it("removes the correct answer even if the database response accidentally includes it", () => {
    const result = mobConfirmationResponseSchema.parse({
      required: true,
      id: "10000000-0000-4000-8000-000000000001",
      target: 7,
      image: "<svg xmlns=\"http://www.w3.org/2000/svg\" />",
      choices: [2, 7, 9, 4],
      retry_seconds: 0,
    });
    expect(result).toEqual({
      required: true,
      id: "10000000-0000-4000-8000-000000000001",
      image: "<svg xmlns=\"http://www.w3.org/2000/svg\" />",
      choices: [2, 7, 9, 4],
      retry_seconds: 0,
    });
    expect("target" in result).toBe(false);
  });
});
