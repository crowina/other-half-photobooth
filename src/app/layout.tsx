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
      <body className="min-h-dvh bg-[#f5f4f0] font-sans text-neutral-950 antialiased">
        <AudioProvider>
          <Navbar />
          <main>{children}</main>
        </AudioProvider>
      </body>
    </html>
  );
}
