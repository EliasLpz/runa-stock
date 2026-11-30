"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { COLOR_SCHEME_STORAGE_KEY } from "@/shared/lib/color-scheme-storage";

/**
 * Esquema claro/oscuro con `next-themes`: pone la clase `.dark` en <html> antes del primer paint
 * (su propio script anti-FOUC) y respeta el sistema por default. La preferencia guardada en
 * Firestore por bodega llega en la Fase 13; aquí sólo vive la del dispositivo.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey={COLOR_SCHEME_STORAGE_KEY}
    >
      {children}
    </NextThemesProvider>
  );
}
