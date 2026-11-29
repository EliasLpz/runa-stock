"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { QuotationEditor } from "@/features/quotations";
import { Button } from "@/shared/ui/button";

/** Cotización nueva en la ubicación activa. */
export function NewQuotationPanel() {
  const slug = useCurrentWorkspaceSlug();
  const router = useRouter();
  const access = useSaleAccess();
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={`/${slug}/cotizaciones`}>
          <ArrowLeft />
          Cotizaciones
        </Link>
      </Button>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Nueva cotización</h1>
        <p className="text-sm text-muted-foreground">{access.locationName}</p>
      </div>
      <QuotationEditor
        customersHref={`/${slug}/clientes`}
        onSaved={(quotationId) => router.push(`/${slug}/cotizaciones/${quotationId}`)}
      />
    </div>
  );
}
