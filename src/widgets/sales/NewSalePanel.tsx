"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { SaleForm } from "@/features/sales";
import { Button } from "@/shared/ui/button";

/** Venta normal en la ubicación activa. */
export function NewSalePanel({ ticketId = null }: { ticketId?: string | null }) {
  const slug = useCurrentWorkspaceSlug();
  const router = useRouter();
  const access = useSaleAccess();
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={`/${slug}/ventas`}>
          <ArrowLeft />
          Ventas
        </Link>
      </Button>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Venta normal</h1>
        <p className="text-sm text-muted-foreground">{access.locationName}</p>
      </div>
      <SaleForm
        customersHref={`/${slug}/clientes`}
        ticketId={ticketId}
        onSaved={(saleId) => router.push(`/${slug}/ventas/${saleId}`)}
      />
    </div>
  );
}
