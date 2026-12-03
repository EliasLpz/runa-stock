"use client";

import {
  FileCog,
  HandCoins,
  MessageCircle,
  Palette,
  ShoppingBag,
  Truck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { useModuleAccess } from "@/entities/module-access";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { cn } from "@/shared/lib/utils";

type SettingsTab = {
  key: string;
  label: string;
  short: string;
  icon: LucideIcon;
  path: string;
};

/**
 * Pestañas de Ajustes (Ajustes 3): Tienda en línea, Cobro (Fase 17), Marca, Documentos PDF y
 * Mensajes (Fase 20) en un solo lugar del menú. En un punto hay tienda y, para su admin, sus datos
 * de contacto en PDF (1.1.6) y sus mensajes; la marca es de toda la bodega. Ventas sólo ve la
 * tienda (Ajustes 4).
 */
export function useSettingsTabs(): SettingsTab[] {
  // Fase 19: tienda y ajustes con la misma decisión que el menú (bandera, cuenta y rol).
  const access = useModuleAccess();
  const { locationId, flags } = access;
  if (locationId === null || access.isLoading) return [];
  const atMain = locationId === MAIN_LOCATION_ID;
  const settings = access.isOpen("settings");
  const tabs: SettingsTab[] = [];
  if (access.isOpen("storefront")) {
    tabs.push({
      key: "tienda",
      label: "Tienda en línea",
      short: "Tienda",
      icon: ShoppingBag,
      path: "/tienda",
    });
    // Fase 17: sus datos de pago (la Fase 18 suma Mercado Pago aquí). Misma gente que la tienda.
    if (flags.enablePaymentDetails) {
      tabs.push({ key: "cobro", label: "Cobro", short: "Cobro", icon: HandCoins, path: "/cobro" });
    }
    // Fase 18.4: entrega (recoger y envío). Va con el cobro en línea mientras dura el piloto.
    if (flags.enableOnlinePayments) {
      tabs.push({
        key: "entrega",
        label: "Entrega",
        short: "Entrega",
        icon: Truck,
        path: "/entrega",
      });
    }
  }
  if (atMain && settings) {
    tabs.push({ key: "marca", label: "Marca", short: "Marca", icon: Palette, path: "/marca" });
  }
  // En un punto, "Documentos PDF" son sus datos de contacto (1.1.6); los edita su admin.
  if (settings) {
    tabs.push({
      key: "documentos",
      label: atMain ? "Documentos PDF" : "Contacto en PDF",
      short: atMain ? "PDF" : "Contacto",
      icon: FileCog,
      path: "/documentos",
    });
  }
  // Fase 20: los textos de WhatsApp de la ubicación (los edita su admin).
  if (settings) {
    tabs.push({
      key: "mensajes",
      label: "Mensajes",
      short: "Mensajes",
      icon: MessageCircle,
      path: "/mensajes",
    });
  }
  return tabs;
}

export function SettingsTabs() {
  const slug = useCurrentWorkspaceSlug();
  const pathname = usePathname();
  const tabs = useSettingsTabs();
  if (tabs.length < 2) return null;

  return (
    <nav
      aria-label="Ajustes"
      className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
    >
      {tabs.map((tab) => {
        const href = `/${slug}${tab.path}`;
        const active = pathname === href || pathname.startsWith(`${href}/`);
        const Icon = tab.icon;
        return (
          <Link
            key={tab.key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-1 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
              active && "bg-background font-medium text-foreground shadow-sm",
            )}
          >
            <Icon className="size-4" aria-hidden />
            <span className="hidden sm:inline">{tab.label}</span>
            <span className="sm:hidden">{tab.short}</span>
          </Link>
        );
      })}
    </nav>
  );
}
