"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SellModeHint } from "@/entities/sale";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { ticketCode, useTicket } from "@/entities/ticket";
import { useSaleAccess } from "@/entities/team";
import { QuotationEditor } from "@/features/quotations";
import { useVisitKey } from "@/shared/hooks/useVisitKey";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";

/** Cotización nueva en la ubicación activa. */
export function NewQuotationPanel({ ticketId = null }: { ticketId?: string | null }) {
  const slug = useCurrentWorkspaceSlug();
  const workspaceId = useCurrentWorkspaceId();
  const { ticket, isLoading } = useTicket(ticketId ? workspaceId : null, ticketId);
  const router = useRouter();
  const access = useSaleAccess();
  // Al volver de la cotización recién guardada, el editor empieza en blanco (no la anterior).
  const visit = useVisitKey();
  return (
    <div className="flex w-full flex-col gap-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={`/${slug}/cotizaciones`}>
          <ArrowLeft />
          Cotizaciones
        </Link>
      </Button>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Nueva cotización</h1>
        <p className="text-sm text-muted-foreground">
          {access.locationName}
          {ticket && (
            <>
              {" "}
              · del ticket <span className="font-mono">{ticketCode(ticket.id)}</span> (
              {ticket.customerName}, {ticket.customerPhone})
            </>
          )}
        </p>
      </div>
      <SellModeHint mode="quotation" />
      {ticketId && isLoading ? (
        <Skeleton className="h-60 w-full" />
      ) : (
        <QuotationEditor
          key={`${ticket?.id ?? "nueva"}-${visit}`}
          ticket={ticket}
          onSaved={(quotationId) => router.push(`/${slug}/cotizaciones/${quotationId}`)}
        />
      )}
    </div>
  );
}
