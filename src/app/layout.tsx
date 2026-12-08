import type { Metadata, Viewport } from "next";
import { AudioProvider } from "@/components/AudioProvider";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "other half — 4 Poses · 1 Song · 2 Cities",
  description:
    "Long-distance photobooth. Shoot your half of a 4-frame photostrip, send the link to your friend, and print both halves together.",
  openGraph: {
    title: "other half — Long-Distance Photobooth",
    description:
      "4 poses, 1 song, 2 cities. Shoot your half and send the link to your friend.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f4f0",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col bg-[#f5f4f0] font-sans text-neutral-950 antialiased">
        <AudioProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-neutral-300/60 bg-[#f5f4f0] py-4 text-center">
            <a
              href="https://instagram.com/axmetxd"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.14em] text-neutral-500 transition hover:text-neutral-950"
            >
              <span>★</span>
              <span>instagram : @axmetxd</span>
            </a>
          </footer>
        </AudioProvider>
      </body>
    </html>
  );
}
