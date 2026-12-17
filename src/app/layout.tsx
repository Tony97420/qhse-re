import type { Metadata, Viewport } from "next";
import { Public_Sans } from "next/font/google";
import "./globals.css";

const font = Public_Sans({ variable: "--font-public-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "QHSE.RE", template: "%s · QHSE.RE" },
  description: "Logiciel de gestion qualité, hygiène, sécurité et environnement.",
  applicationName: "QHSE.RE",
  appleWebApp: { capable: true, title: "QHSE.RE", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#14181d", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
