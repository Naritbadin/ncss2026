import Image from "next/image";
import { LogOut } from "lucide-react";

import { logoutAction } from "@/actions/auth";
import { StudentNavigation } from "@/components/student-navigation";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireStudent } from "@/lib/auth";
import { getSchoolProfile } from "@/lib/school-profile";

export default async function StudentLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const student = await requireStudent();
  const school = await getSchoolProfile();

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-brand-border/70 bg-surface text-card-foreground lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-brand-border/60 px-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-brand-border bg-brand-soft p-1.5">
            <Image alt={`ตรา${school.nameTh}`} className="h-full w-full object-contain" height={48} src="/ncss-logo.png" width={48} />
          </div>
          <div>
            <p className="font-semibold">NCSS 2026</p>
            <p className="max-w-36 truncate text-xs text-muted-foreground">{school.nameTh}</p>
          </div>
        </div>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3 pb-6">
          <StudentNavigation />
        </nav>
      </aside>
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-brand-border/70 bg-surface/95 text-card-foreground backdrop-blur-sm">
          <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div>
              <p className="text-sm text-muted-foreground">ระบบนักเรียน</p>
              <p className="font-semibold">
                {student.prefix}
                {student.firstname} {student.lastname}
              </p>
            </div>
            <form action={logoutAction}>
              <SubmitButton pendingText="กำลังออก" size="sm" variant="outline">
                <LogOut className="h-4 w-4" aria-hidden="true" />
                ออก
              </SubmitButton>
            </form>
          </div>
          <nav aria-label="เมนูนักเรียน" className="flex gap-1 overflow-x-auto border-t border-brand-border/70 bg-surface px-2 py-1 lg:hidden">
            <StudentNavigation mobile />
          </nav>
        </header>
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 py-6 text-card-foreground outline-none sm:px-6 sm:py-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
