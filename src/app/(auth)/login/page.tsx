import { LockKeyhole, ShieldCheck, TimerReset, UserRound, UsersRound } from "lucide-react";
import Image from "next/image";
import { redirect } from "next/navigation";

// impeccable-disable design-system-font-size: the signed-off login display size is tuned to keep the Thai school-system title on one line.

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
    <main id="main-content" tabIndex={-1} className="grid min-h-dvh bg-[#f7f9fc] text-slate-900 outline-none lg:grid-cols-[1.06fr_0.94fr]">
      <section className="relative hidden min-h-dvh overflow-hidden lg:block">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url('/bg-login.jpg')" }} />
        <div className="absolute inset-0 bg-gradient-to-b from-sky-50/92 via-sky-50/48 to-slate-950/28" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(248,250,252,0.88),rgba(248,250,252,0.35)_56%,rgba(15,23,42,0.08))]" />

        <div className="relative z-10 flex min-h-dvh flex-col p-14 xl:p-20">
          <div className="max-w-5xl">
            <div className="flex items-center gap-5">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-white/82 p-2 shadow-sm ring-1 ring-white/80 backdrop-blur-sm">
                <Image
                  alt={`ตรา${school.nameTh}`}
                  className="h-full w-full object-contain"
                  height={80}
                  priority
                  src="/ncss-logo.png"
                  width={80}
                />
              </div>
              <div>
                <p className="text-3xl font-semibold leading-tight text-slate-800">{school.nameTh}</p>
                <p className="mt-1 text-base font-medium text-slate-600">ต.นาจาน อ.สีชมพู จ.ขอนแก่น</p>
              </div>
            </div>

            <div className="mt-16 max-w-5xl">
              <p className="text-sm font-semibold text-sky-700">NCSS 2026</p>
              <h1 className="mt-3 whitespace-nowrap text-[2.45rem] font-semibold leading-tight tracking-normal text-slate-800 xl:text-[2.7rem]">
                ระบบสารสนเทศเพื่อการบริหารจัดการโรงเรียน
              </h1>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-700">
                แพลตฟอร์มสำหรับครู บุคลากร และผู้บริหาร เพื่อจัดการข้อมูลการมาเรียน การปฏิบัติงาน และงานทะเบียนอย่างเป็นระบบ
              </p>
            </div>

            <div className="mt-14 grid max-w-2xl grid-cols-3 gap-8">
              <div className="text-slate-700">
                <ShieldCheck className="h-8 w-8 text-sky-700" aria-hidden="true" />
                <p className="mt-3 font-semibold text-slate-900">ปลอดภัย</p>
                <p className="mt-1 text-sm leading-6 text-slate-600">ควบคุมสิทธิ์ตามบทบาท</p>
              </div>
              <div className="text-slate-700">
                <TimerReset className="h-8 w-8 text-sky-700" aria-hidden="true" />
                <p className="mt-3 font-semibold text-slate-900">รวดเร็ว</p>
                <p className="mt-1 text-sm leading-6 text-slate-600">งานประจำวันทำได้ทันที</p>
              </div>
              <div className="text-slate-700">
                <UsersRound className="h-8 w-8 text-sky-700" aria-hidden="true" />
                <p className="mt-3 font-semibold text-slate-900">เชื่อมโยง</p>
                <p className="mt-1 text-sm leading-6 text-slate-600">ข้อมูลโรงเรียนอยู่ในที่เดียว</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10 sm:px-6 lg:px-10">
        <div className="absolute inset-0 lg:hidden">
          <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url('/bg-login.jpg')" }} />
          <div className="absolute inset-0 bg-white/88" />
        </div>
        <div className="absolute inset-0 hidden bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.12),transparent_34%),linear-gradient(180deg,#ffffff,#f7f9fc)] lg:block" />

        <div className="relative z-10 w-full max-w-xl">
          <div className="rounded-xl border border-slate-200 bg-white/96 p-6 shadow-[0_8px_28px_rgba(15,23,42,0.08)] sm:p-8 lg:p-10">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-white p-3 shadow-sm ring-1 ring-slate-200">
                <Image
                  alt={`ตรา${school.nameTh}`}
                  className="h-full w-full object-contain"
                  height={96}
                  priority
                  src="/ncss-logo.png"
                  width={96}
                />
              </div>
              <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-sm font-medium text-sky-700">
                <LockKeyhole className="h-4 w-4" aria-hidden="true" />
                เข้าสู่ระบบ
              </div>
              <h2 className="mt-4 text-2xl font-semibold tracking-normal text-slate-900">
                ระบบสารสนเทศ {school.nameTh}
              </h2>
              <p className="mt-2 text-sm text-slate-500">กรุณาเข้าสู่ระบบเพื่อใช้งาน</p>
            </div>

            <form action={loginAction} className="mt-8 space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="username">
                  ชื่อผู้ใช้งาน
                </label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input
                    autoComplete="username"
                    className="flex h-12 w-full rounded-md border border-slate-300 bg-white px-10 py-2 text-base text-slate-900 shadow-sm outline-none transition-colors placeholder:text-slate-500 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                    id="username"
                    name="username"
                    placeholder="กรอกชื่อผู้ใช้งาน"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="password">
                  รหัสผ่าน
                </label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input
                    autoComplete="current-password"
                    className="flex h-12 w-full rounded-md border border-slate-300 bg-white px-10 py-2 text-base text-slate-900 shadow-sm outline-none transition-colors placeholder:text-slate-500 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                    id="password"
                    name="password"
                    placeholder="กรอกรหัสผ่าน"
                    type="password"
                  />
                </div>
              </div>

              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-1 py-2 text-left">
                <input
                  className="mt-0.5 h-5 w-5 shrink-0 accent-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
                  defaultChecked
                  name="remember"
                  type="checkbox"
                  value="yes"
                />
                <span className="block text-sm font-medium text-slate-700">จดจำการเข้าสู่ระบบ</span>
              </label>

              {errorMessage ? (
                <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {errorMessage}
                </p>
              ) : null}

              <SubmitButton
                className="w-full border-brand bg-brand text-brand-solid-foreground hover:border-primary hover:bg-primary"
                pendingText="กำลังเข้าสู่ระบบ"
                size="lg"
              >
                เข้าสู่ระบบ
              </SubmitButton>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}
