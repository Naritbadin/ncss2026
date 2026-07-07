import type { Metadata } from "next";
import { Kanit } from "next/font/google";
import { Toaster } from "@/components/ui/toaster";
import { WebVitalsReporter } from "@/components/web-vitals-reporter";
import "./globals.css";

const kanit = Kanit({
  variable: "--font-kanit",
  subsets: ["latin", "thai"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "NCSS 2026",
  description: "ระบบบันทึกเวลาปฏิบัติงานและเช็คชื่อนักเรียน โรงเรียนนาจานศึกษา",
  icons: {
    icon: "/icon.png",
    apple: "/apple-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${kanit.variable} h-full antialiased`}>
      <body className="min-h-full bg-background text-foreground">
        {children}
        <WebVitalsReporter />
        <Toaster />
      </body>
    </html>
  );
}
