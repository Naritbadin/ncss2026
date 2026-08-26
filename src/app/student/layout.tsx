import { LogOut } from "lucide-react";

import { logoutAction } from "@/actions/auth";
import { AnnouncementPopup } from "@/components/announcement-popup";
import { SchoolHomeLink } from "@/components/school-home-link";
import { StudentMobileNavigation, StudentNavigation } from "@/components/student-navigation";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireStudent } from "@/lib/auth";
import { getPopupAnnouncements } from "@/lib/announcement-data";
import { getPopupCalendarEvents } from "@/lib/daily-popup-data";
import { getSchoolProfile } from "@/lib/school-profile";

export default async function StudentLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const student = await requireStudent();
  const [school, popupAnnouncements, popupCalendarEvents] = await Promise.all([
    getSchoolProfile(),
    getPopupAnnouncements(student),
    getPopupCalendarEvents(student),
  ]);

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-brand-border/70 bg-surface text-card-foreground lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-brand-border/60 px-5">
          <SchoolHomeLink href="/student" schoolName={school.nameTh} />
        </div>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3 pb-6">
          <StudentNavigation />
        </nav>
      </aside>
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-brand-border/70 bg-surface/95 text-card-foreground backdrop-blur-sm">
          <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <SchoolHomeLink className="lg:hidden" compact href="/student" schoolName={school.nameTh} />
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">ระบบนักเรียน</p>
                <p className="truncate font-semibold">
                  {student.prefix}
                  {student.firstname} {student.lastname}
                </p>
              </div>
            </div>
            <form action={logoutAction}>
              <SubmitButton pendingText="กำลังออก" size="sm" variant="outline">
                <LogOut className="h-4 w-4" aria-hidden="true" />
                ออก
              </SubmitButton>
            </form>
          </div>
          <StudentMobileNavigation />
        </header>
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 py-6 text-card-foreground outline-none sm:px-6 sm:py-8 lg:px-8">{children}</main>
      </div>
      <AnnouncementPopup announcements={popupAnnouncements} calendarEvents={popupCalendarEvents} calendarHref="/student/calendar#announcements" />
    </div>
  );
}
