import { createMiddleware } from "@tanstack/react-start";

export const HUMAN_CHECK_EVENT = "clan-human-check";

// The database refuses combat actions while a digit check is pending; this only tells the open page to show it.
export const humanCheckSignal = createMiddleware({ type: "function" }).client(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error instanceof Error && error.message.includes("rəqəm təsdiqini") && typeof window !== "undefined") {
      window.dispatchEvent(new Event(HUMAN_CHECK_EVENT));
    }
    throw error;
  }
});
