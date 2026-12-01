import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ErrorListener } from "./providers/error-listener";
import { PwaRegister } from "./providers/pwa-register";
import { QueryProvider } from "./providers/query-provider";
import { SessionProvider } from "./providers/session-provider";
import { ThemeProvider } from "./providers/theme-provider";
import { Toaster } from "@/shared/ui/sonner";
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
  title: {
    default: "Runa Stock · Inventario para bodegas y puntos de venta",
    template: "%s · Runa Stock",
  },
  description:
    "Inventario multi-bodega: compras por pieza o por lote surtido, asignaciones a puntos, ventas, cotizaciones y cuenta corriente.",
  applicationName: "Runa Stock",
  // Íconos por convención de archivos de Next: `src/app/favicon.ico`, `icon.png` y `apple-icon.png`
  // (Safari no usa el manifiesto para la pantalla de inicio). Se regeneran con `npm run icons`. En
  // el dominio propio de una bodega con ícono, `src/proxy.ts` sirve los suyos en esas mismas rutas.
  appleWebApp: { capable: true, title: "Runa Stock", statusBarStyle: "black-translucent" },
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // `next-themes` muta la clase de <html> antes de que React hidrate.
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <ThemeProvider>
          <QueryProvider>
            <SessionProvider>{children}</SessionProvider>
          </QueryProvider>
          <Toaster />
        </ThemeProvider>
        <PwaRegister />
        <ErrorListener />
      </body>
    </html>
  );
}
