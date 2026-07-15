import type { Metadata, Viewport } from "next";
import { Kanit } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { SkipToContentLink } from "@/components/skip-to-content-link";
import { Toaster } from "@/components/ui/toaster";
import { WebVitalsReporter } from "@/components/web-vitals-reporter";
import { DEFAULT_SCHOOL_PROFILE } from "@/lib/school-profile";
import "./globals.css";

const kanit = Kanit({
  variable: "--font-kanit",
  subsets: ["latin", "thai"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "NCSS 2026",
  description: `ระบบบันทึกเวลาปฏิบัติงานและเช็คชื่อนักเรียน ${DEFAULT_SCHOOL_PROFILE.nameTh}`,
  applicationName: "NCSS 2026",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "NCSS 2026",
  },
  icons: {
    icon: "/icon.png",
    apple: "/apple-icon.png",
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#c7360a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${kanit.variable} h-full antialiased`}>
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
      </head>
      <body className="min-h-full bg-background text-foreground">
        <SkipToContentLink />
        {children}
        <ServiceWorkerRegister />
        <WebVitalsReporter />
        <Toaster />
      </body>
    </html>
  );
}
