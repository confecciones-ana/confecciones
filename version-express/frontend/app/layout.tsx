import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { brandColor, getBrand } from "@/lib/customer";
import { InstallWorker } from "./customer/install-worker";
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource-variable/playfair-display/wght.css";
import "./globals.css";
import "./customer/customer.css";

export const metadata: Metadata = {
  title: { default: "Taller de Doña Ana", template: "%s · Taller de Doña Ana" },
  description: "Catálogo y solicitudes del taller de confección y arreglos de Doña Ana.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const brand = await getBrand();
  const theme = {
    "--primary": brandColor(brand.color_primario, "#743b25"),
    "--secondary": brandColor(brand.color_secundario, "#f4e8db"),
  } as CSSProperties;
  return <html lang="es-CO">
    <body style={theme}>
      {children}
      <InstallWorker />
    </body>
  </html>;
}
