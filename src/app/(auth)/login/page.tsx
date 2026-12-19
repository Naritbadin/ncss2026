import { LockKeyhole, ShieldCheck, TimerReset, UserRound, UsersRound } from "lucide-react";
import Image from "next/image";
import { redirect } from "next/navigation";

import { loginAction } from "@/actions/auth";
import { SubmitButton } from "@/components/ui/submit-button";
import { getCurrentUser } from "@/lib/auth";
import { getSchoolProfile } from "@/lib/school-profile";
import { staffHomePathForRole } from "@/lib/staff-home";

type LoginPageProps = {
  searchParams?: Promise<{
    error?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const currentUser = await getCurrentUser();
  if (currentUser) {
    redirect(currentUser.accountType === "student" ? "/student" : staffHomePathForRole(currentUser.role));
  }

  const school = await getSchoolProfile();
  const params = await searchParams;
  const errorMessage =
    params?.error === "missing"
      ? "กรุณากรอก username และ password"
      : params?.error === "invalid"
        ? "username หรือ password ไม่ถูกต้อง"
        : params?.error === "not-enrolled"
          ? "ยังไม่พบการจัดห้องเรียนในปีการศึกษาปัจจุบัน กรุณาติดต่อครูที่ปรึกษาหรือผู้ดูแลระบบ"
          : params?.error === "unavailable"
            ? "ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่อีกครั้ง"
            : params?.error === "limited"
              ? "พยายามเข้าสู่ระบบหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่"
              : null;

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="campus-workspace campus-workspace-auth grid min-h-dvh outline-none lg:grid-cols-[1.08fr_0.92fr]"
    >
      <section className="relative hidden min-h-dvh overflow-hidden lg:flex">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: "url('/bg-login.jpg')" }}
        />
        <div className="absolute inset-0 bg-[linear-gradient(155deg,rgba(238,241,252,0.97)_0%,rgba(238,241,252,0.92)_52%,rgba(238,241,252,0.82)_100%)]" />

        <div className="relative z-10 flex min-h-dvh w-full flex-col justify-between p-12 xl:p-16">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-card p-2 shadow-sm">
              <Image
                alt={`ตรา${school.nameTh}`}
                className="h-full w-full object-contain"
                height={64}
                priority
                src="/ncss-logo.png"
                width={64}
              />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-semibold leading-tight text-foreground">{school.nameTh}</p>
              <p className="mt-0.5 text-sm font-medium text-foreground/75">
                ต.นาจาน อ.สีชมพู จ.ขอนแก่น · NCSS 2026
              </p>
            </div>
          </div>

          <div className="my-12 max-w-2xl">
            <h1 className="max-w-2xl text-3xl font-semibold leading-[1.22] tracking-[-0.02em] text-foreground xl:text-4xl">
              ระบบสารสนเทศเพื่อการบริหารจัดการโรงเรียน
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-foreground/80">
              แพลตฟอร์มสำหรับครู บุคลากร และผู้บริหาร เพื่อจัดการข้อมูลการมาเรียน การปฏิบัติงาน และงานทะเบียนอย่างเป็นระบบ
            </p>
          </div>

          <div className="grid max-w-2xl grid-cols-3 gap-6 border-t border-brand-border/80 pt-7">
            <div>
              <ShieldCheck className="h-6 w-6 text-brand" aria-hidden="true" />
              <p className="mt-3 font-semibold text-foreground">ปลอดภัย</p>
              <p className="mt-1 text-sm leading-6 text-foreground/75">ควบคุมสิทธิ์ตามบทบาท</p>
            </div>
            <div>
              <TimerReset className="h-6 w-6 text-brand" aria-hidden="true" />
              <p className="mt-3 font-semibold text-foreground">รวดเร็ว</p>
              <p className="mt-1 text-sm leading-6 text-foreground/75">งานประจำวันทำได้ทันที</p>
            </div>
            <div>
              <UsersRound className="h-6 w-6 text-brand" aria-hidden="true" />
              <p className="mt-3 font-semibold text-foreground">เชื่อมโยง</p>
              <p className="mt-1 text-sm leading-6 text-foreground/75">ข้อมูลโรงเรียนอยู่ในที่เดียว</p>
            </div>
          </div>
        </div>
      </section>

      <section className="relative flex min-h-dvh items-center justify-center bg-background px-4 py-8 sm:px-6 lg:px-12">
        <div className="absolute inset-0 lg:hidden">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: "url('/bg-login.jpg')" }}
          />
          <div className="absolute inset-0 bg-background/92" />
        </div>

        <div className="relative z-10 w-full max-w-md">
          <div className="panel-surface rounded-2xl bg-card p-6 sm:p-8 lg:p-9">
            <div className="mb-6 flex flex-col items-center text-center lg:hidden">
              <div className="flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-2xl bg-card p-2 shadow-sm">
                <Image
                  alt={`ตรา${school.nameTh}`}
                  className="h-full w-full object-contain"
                  height={72}
                  priority
                  src="/ncss-logo.png"
                  width={72}
                />
              </div>
              <p className="mt-3 text-sm font-medium text-muted-foreground">{school.nameTh}</p>
            </div>

            <div className="text-center lg:text-left">
              <h2 className="text-2xl font-semibold tracking-[-0.015em] text-foreground">
                เข้าสู่ระบบ
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                <span className="lg:hidden">กรอกบัญชีผู้ใช้เพื่อเข้าใช้งานระบบ</span>
                <span className="hidden lg:inline">กรอกบัญชีผู้ใช้เพื่อเข้าใช้งานระบบสารสนเทศ {school.nameTh}</span>
              </p>
            </div>

            <form action={loginAction} className="mt-7 space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground" htmlFor="username">
                  ชื่อผู้ใช้งาน
                </label>
                <div className="relative">
                  <UserRound
                    className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    autoComplete="username"
                    className="flex h-12 w-full rounded-lg border border-input bg-card pl-10 pr-3.5 py-2 text-base text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/35"
                    id="username"
                    name="username"
                    placeholder="กรอกชื่อผู้ใช้งาน"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground" htmlFor="password">
                  รหัสผ่าน
                </label>
                <div className="relative">
                  <LockKeyhole
                    className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    autoComplete="current-password"
                    className="flex h-12 w-full rounded-lg border border-input bg-card pl-10 pr-3.5 py-2 text-base text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/35"
                    id="password"
                    name="password"
                    placeholder="กรอกรหัสผ่าน"
                    type="password"
                  />
                </div>
              </div>

              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 py-1 text-left">
                <input
                  className="h-5 w-5 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  defaultChecked
                  name="remember"
                  type="checkbox"
                  value="yes"
                />
                <span className="text-sm font-medium text-foreground">จดจำการเข้าสู่ระบบ</span>
              </label>

              {errorMessage ? (
                <p
                  className="rounded-lg border border-destructive/25 bg-destructive/8 px-3.5 py-2.5 text-sm font-medium text-destructive"
                  role="alert"
                >
                  {errorMessage}
                </p>
              ) : null}

              <SubmitButton className="w-full" pendingText="กำลังเข้าสู่ระบบ" size="lg">
                เข้าสู่ระบบ
              </SubmitButton>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}
