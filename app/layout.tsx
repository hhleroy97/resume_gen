import type { ReactNode } from "react";
import "./globals.css";
import { ThemeProvider } from "../components/theme-provider";
import { Toaster } from "sonner";

export const metadata = {
  title: "Resume Builder",
  description: "Generate a tailored resume from jobs-w-skills.json",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <div className="container py-10">{children}</div>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}

