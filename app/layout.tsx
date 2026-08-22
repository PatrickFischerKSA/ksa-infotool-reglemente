import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://patrickfischerksa.github.io/ksa-infotool-reglemente/"),
  title: "KSA Infotool · Reglemente",
  description: "Fragen zu den Reglementen der Kantonsschule Ausserschwyz verständlich klären.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
  openGraph: {
    title: "KSA Infotool",
    description: "Reglemente verständlich finden.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "KSA Infotool – Reglemente verständlich finden" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="de"><body>{children}</body></html>;
}
