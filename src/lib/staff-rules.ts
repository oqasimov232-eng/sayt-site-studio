export const ROOM_MODERATOR = "room_moderator";
export const staffRoleLabel = (role: string) => role === "admin" ? "Administrator" : role === ROOM_MODERATOR ? "Otaq Nəzarətçisi" : "";
// Chat moderation links are shown to the administrator and to room moderators only; the database re-checks every action.
export const canModerate = (roles: readonly string[]) => roles.includes("admin") || roles.includes(ROOM_MODERATOR);
