import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { unsubscribeInfo } from "@/entities/campaign/server";
import { UnsubscribeButton } from "@/features/campaigns";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";

export const metadata: Metadata = { title: "Darte de baja", robots: { index: false } };

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * Página de baja de las campañas (Fase 25, D-25.7): dice de quién son los correos y un botón (no se
 * da de baja sólo con abrirla: los antivirus de correo abren los enlaces solos).
 */
async function Unsubscribe({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await connection();
  const db = getAdminFirestore();
  const business = TOKEN.test(token) && db ? await unsubscribeInfo(db, token) : null;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-4 py-10">
      {business ? (
        <>
          <h1 className="text-xl font-semibold text-foreground">
            ¿Ya no quieres correos de {business}?
          </h1>
          <p className="text-sm text-muted-foreground">
            Dejarán de llegarte sus promociones. Los avisos de tus pedidos siguen llegando.
          </p>
          <UnsubscribeButton token={token} />
        </>
      ) : (
        <>
          <h1 className="text-xl font-semibold text-foreground">Este enlace ya no sirve</h1>
          <p className="text-sm text-muted-foreground">
            Si te siguen llegando correos, responde a cualquiera de ellos y pide que te den de baja.
          </p>
        </>
      )}
    </main>
  );
}

export default function UnsubscribePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <Unsubscribe params={params} />
    </Suspense>
  );
}
