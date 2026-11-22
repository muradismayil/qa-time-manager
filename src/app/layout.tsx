import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Sidebar from "@/components/Sidebar";
import { ToastProvider } from "@/components/ToastProvider";
import RunningTimerSlot from "@/components/time/RunningTimerSlot";
import { Suspense } from "react";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "QA Time Manager",
  description:
    "Plan testing time, run checklists and write bug reports for manual QA.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full">
        <ToastProvider>
          <Sidebar
            timer={
              <Suspense fallback={null}>
                <RunningTimerSlot />
              </Suspense>
            }
          />
          <main className="min-w-0 flex-1 px-6 py-8 lg:px-10">{children}</main>
        </ToastProvider>
      </body>
    </html>
  );
}
