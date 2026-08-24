export const STUDENT_NAVIGATION_HREFS = [
  "/student",
  "/student/attendance",
  "/student/profile",
  "/student/card",
  "/student/calendar",
  "/student/sdq",
  "/student/sdq/results",
] as const;

export function activeStudentNavigationHref(pathname: string) {
  return STUDENT_NAVIGATION_HREFS.filter((href) =>
    href === "/student"
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`),
  ).sort((a, b) => b.length - a.length)[0];
}
