import {
  BentoFeatures,
  HeroSection,
  LandingFooter,
  LandingNavbar,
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
 */
export default function Home() {
  return (
    <div className="dark flex min-h-svh flex-1 flex-col bg-background text-foreground">
      <LandingNavbar />
      <main className="flex-1">
        <HeroSection />
        <ProductShowcase />
        <BentoFeatures />
        <StepsSection />
      </main>
      <LandingFooter />
    </div>
  );
}
