import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { parseTheme } from "@/entities/workspace/model/theme";
import { BrandFrame } from "@/entities/workspace/ui/BrandFrame";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { DomainLoginScreen } from "./domain-login-screen";

// Sin título propio: la raíz de un dominio cae aquí con la tienda cerrada y al compartirla tiene
// que decir el nombre de la bodega (`[slug]/layout.tsx`), no "Entrar".
export const metadata: Metadata = { robots: { index: false } };

async function Access({ params }: { params: Promise<{ slug: string }> }) {
  const slug = decodeURIComponent((await params).slug);
  await connection();
  const db = getAdminFirestore();
  if (!db) notFound();
  const owner = (await db.collection("usernames").doc(slug).get()).data()?.ownerId;
  if (typeof owner !== "string") notFound();
  const workspace = (await db.collection("workspaces").doc(owner).get()).data();
  if (!workspace || workspace.status !== "active") notFound();
  const theme = parseTheme(workspace.theme);
  const name = typeof workspace.name === "string" ? workspace.name : slug;
  return (
    <BrandFrame theme={theme}>
      <DomainLoginScreen workspaceId={owner} slug={slug} name={name} logoUrl={theme.logoUrl} />
    </BrandFrame>
  );
}

/**
 * Login con la marca de la bodega (Fase 14): `cdr.com/login` llega aquí por `src/proxy.ts`. Sólo
 * deja entrar a la gente de la bodega (D-14.3); `/{slug}/acceso` también sirve sin dominio.
 */
export default function AccesoPage(props: PageProps<"/[slug]/acceso">) {
  return (
    <Suspense fallback={<FullScreenLoader poweredBy />}>
      <Access params={props.params} />
    </Suspense>
  );
}
