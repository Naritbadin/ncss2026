export function normalizeAdminPeopleReturnTo(value: string | undefined) {
  const target = String(value ?? "").trim();
  if (target.length > 1000) return null;
  if (target === "/admin/people" || target.startsWith("/admin/people?")) return target;
  return null;
}
