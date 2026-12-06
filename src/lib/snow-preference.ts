import { useSyncExternalStore } from "react";

const KEY = "clan-snow-enabled";
const EVENT = "clan-snow-change";
let enabled = true;

function read() {
  try { return window.localStorage.getItem(KEY) !== "off"; }
  catch { return enabled; }
}

function subscribe(notify: () => void) {
  const storage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) notify(); };
  window.addEventListener(EVENT, notify);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(EVENT, notify);
    window.removeEventListener("storage", storage);
  };
}

export function setSnowEnabled(value: boolean) {
  enabled = value;
  try { window.localStorage.setItem(KEY, value ? "on" : "off"); } catch { /* Storage can be unavailable. */ }
  window.dispatchEvent(new Event(EVENT));
}

export function useSnowEnabled() {
  return useSyncExternalStore(subscribe, read, () => false);
}