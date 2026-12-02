import { getPublicFeatureFlags } from "@/entities/feature-flags/server";
import {
  BentoFeatures,
  HeroSection,
  LandingFooter,
  LandingNavbar,
  OnlinePaymentsSection,
  ProductShowcase,
  StepsSection,
} from "@/widgets/landing";

/**
 * Landing de Runa Stock con la estructura de la de Runa Forge: título grande con la versión arriba,
 * entrada, capturas reales con vista ampliada, funciones, cómo funciona y pie. Siempre en oscuro
 * (marca Runa Stock, no de ninguna bodega) con el color de la plataforma.
 *
 * Sólo vive en el dominio de la plataforma: en el dominio propio de una bodega, `src/proxy.ts`
 * reescribe `/` a la tienda de esa bodega.
 *
 * Cobro en línea (Fase 18, §9.5): su sección y su renglón sólo con la bandera global encendida
 * (en piloto no se anuncia). Las banderas se leen en caché, así que la página sigue estática.
 */
export default async function Home() {
  const { enableOnlinePayments } = await getPublicFeatureFlags();
  return (
    <div className="dark flex min-h-svh flex-1 flex-col bg-background text-foreground">
      <LandingNavbar />
      <main className="flex-1">
        <HeroSection />
        <ProductShowcase />
        <BentoFeatures onlinePayments={enableOnlinePayments} />
        {enableOnlinePayments && <OnlinePaymentsSection />}
        <StepsSection />
      </main>
      <LandingFooter />
    </div>
  );
}
