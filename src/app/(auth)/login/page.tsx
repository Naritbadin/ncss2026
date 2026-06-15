import { School } from "lucide-react";
import Image from "next/image";

import { loginAction } from "@/actions/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

type LoginPageProps = {
  searchParams?: Promise<{
    error?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const errorMessage =
    params?.error === "missing"
      ? "กรุณากรอก username และ password"
      : params?.error === "invalid"
        ? "username หรือ password ไม่ถูกต้อง"
        : params?.error === "unavailable"
          ? "ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่อีกครั้ง"
          : params?.error === "limited"
            ? "พยายามเข้าสู่ระบบหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่"
        : null;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-md">
        <div className="hidden">
          <div className="mb-8 flex h-24 w-24 items-center justify-center rounded-lg border border-white/20 bg-white/12 p-3 backdrop-blur">
            <Image
              alt="ตราโรงเรียนนาจานศึกษา"
              className="h-full w-full object-contain"
              height={96}
              priority
              src="/ncss-logo.png"
              width={96}
            />
          </div>
          <p className="text-sm font-medium text-orange-200">NCSS 2026</p>
          <h1 className="mt-3 max-w-xl text-4xl font-semibold leading-tight tracking-normal">
            ระบบสารสนเทศโรงเรียนนาจานศึกษา
          </h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-orange-50/80">
            จัดการการมาเรียน การมาปฏิบัติงาน และข้อมูลพื้นฐานของโรงเรียนในพื้นที่เดียว
          </p>
        </div>
      <Card className="w-full">
        <CardHeader className="flex flex-col items-center text-center">
          <div className="mb-2 flex h-20 w-20 items-center justify-center rounded-lg border bg-white p-2">
            <Image
              alt="ตราโรงเรียนนาจานศึกษา"
              className="h-full w-full object-contain"
              height={80}
              priority
              src="/ncss-logo.png"
              width={80}
            />
          </div>
          <div className="flex items-center gap-2 text-xs font-medium uppercase text-[#39766b]">
            <School className="h-4 w-4" aria-hidden="true" />
            NCSS 2026
          </div>
          <CardTitle>เข้าสู่ระบบ</CardTitle>
          <CardDescription>
            โรงเรียนนาจานศึกษา ระบบบันทึกเวลาและเช็คชื่อนักเรียน
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={loginAction} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="username">
                Username
              </label>
              <Input id="username" name="username" autoComplete="username" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="password">
                Password
              </label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
              />
            </div>
            {errorMessage ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {errorMessage}
              </p>
            ) : null}
            <SubmitButton
              className="w-full"
              pendingText="กำลังเข้าสู่ระบบ"
              size="lg"
            >
              เข้าสู่ระบบ
            </SubmitButton>
          </form>
        </CardContent>
      </Card>
      </section>
    </main>
  );
}
