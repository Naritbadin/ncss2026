/** Select one visible menu for a nested route; the admin dashboard is exact-only. */
export function activeStaffNavigationHref(pathname: string, hrefs: readonly string[]) {
  return hrefs
    .filter((href) => pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0] ?? null;
}
