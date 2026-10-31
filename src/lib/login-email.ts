export const loginEmail = (l: string) =>
  `${l.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, (c) => "x" + c.charCodeAt(0))}@qanli.local`;
