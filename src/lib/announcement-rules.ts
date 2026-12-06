export const ANNOUNCEMENT_MAX = 1500;
export type Announcement = { id: string; body: string };
/** Mirrors admin_announcement_set: trimmed text, empty means "remove the current announcement". */
export function cleanAnnouncement(text: string) { return text.trim().slice(0, ANNOUNCEMENT_MAX); }
/** A read announcement never returns; a newer one (different id) shows again. */
export function visibleAnnouncement(current: Announcement | null | undefined, readIds: ReadonlySet<string>) {
  return current && current.body && !readIds.has(current.id) ? current : null;
}
