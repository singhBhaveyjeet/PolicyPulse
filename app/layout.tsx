import type { Metadata } from "next";
import localFont from "next/font/local";
// @ts-ignore -- CSS side-effect imports are handled by the Next.js bundler.
import "./theme.css";
// @ts-ignore -- CSS side-effect imports are handled by the Next.js bundler.
import "./globals.css";

const inter = localFont({
  src: "../public/fonts/InterLatinVariable.woff2",
  variable: "--font-inter",
  display: "swap",
  weight: "100 900",
  style: "normal",
});

export const metadata: Metadata = {
  title: {
    default: "PolicyPulse | Your insurance workspace",
    template: "%s | PolicyPulse",
  },
  description: "A focused workspace for insurance agents. Organize policy records, prioritize renewals and understand your portfolio—without changing your spreadsheet workflow.",
  applicationName: "PolicyPulse",
  icons: {
    icon: "/policypulse-mark.svg",
    shortcut: "/policypulse-mark.svg",
    apple: "/policypulse-logo.png",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={inter.variable}><body>{children}</body></html>;
}
