import "@fontsource-variable/onest";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Pulse: how your store did, in one sentence",
  description: "An analytics dashboard for small online sellers: how the store did, compared with before, and what needs attention.",
  icons: {
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%232a78d6' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2 13h4l2.5-7 4 13 3-9 1.5 3H22'/%3E%3C/svg%3E",
  },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1011" },
  ],
};

// Applies a saved light/dark choice before first paint, so the page never flashes
// the other theme. Runs as the first child of <body>; <head> is left to Next.
const themeScript = `try{var t=localStorage.getItem("pulse-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <a className="skip" href="#main">
          Skip to the dashboard
        </a>
        {children}
      </body>
    </html>
  );
}
