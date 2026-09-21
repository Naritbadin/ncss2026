import { LogOut } from "lucide-react";

import { logoutAction } from "@/actions/auth";
import { AnnouncementPopup } from "@/components/announcement-popup";
import { SchoolHomeLink } from "@/components/school-home-link";
import { WorkspaceHeaderMetrics } from "@/components/workspace-header-metrics";
import { StudentWorkspaceNavigation } from "@/components/student-navigation";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireStudent } from "@/lib/auth";
import { getPopupAnnouncements } from "@/lib/announcement-data";
import { getPopupCalendarEvents } from "@/lib/daily-popup-data";
import { bangkokNow } from "@/lib/school-time";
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
    <div className="campus-workspace">
      <div>
        <header className="campus-header">
          <WorkspaceHeaderMetrics />
          <div className="campus-container campus-header-inner">
            <div className="flex min-w-0 items-center gap-3">
              <SchoolHomeLink compact href="/student" schoolName={school.nameTh} />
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
          <div className="campus-container"><StudentWorkspaceNavigation /></div>
        </header>
        <main id="main-content" tabIndex={-1} className="campus-container campus-main text-card-foreground outline-none">{children}</main>
      </div>
      <AnnouncementPopup announcements={popupAnnouncements} calendarEvents={popupCalendarEvents} calendarHref="/student/calendar#announcements" dismissalKey={`student:${student.id}:${bangkokNow().date}`} />
    </div>
  );
}
