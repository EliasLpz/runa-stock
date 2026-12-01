import { TriangleAlert } from "lucide-react";
import { PAYMENT_ALERT_LABELS } from "@/entities/payment";
import type { PaymentAlert } from "@/entities/sale";
import { formatCents } from "@/shared/lib/format";

const when = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

/**
 * Aviso del cobro en línea (D-P12) en la venta o la cotización: pagaron de más, pagaron algo
 * cancelado, reembolso o contracargo. Nada se cancela solo: el punto decide en su cuenta.
 */
export function PaymentAlertNotice({ alert }: { alert: PaymentAlert | null }) {
  if (!alert) return null;
  return (
    <section
      role="status"
      className="flex gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-foreground">{PAYMENT_ALERT_LABELS[alert.kind]}</p>
        <p className="text-xs text-muted-foreground">
          <span className="font-mono">{formatCents(alert.amountCents)}</span> ·{" "}
          {when.format(alert.at)}
          {alert.reference ? (
            <>
              {" "}
              · Pago <span className="font-mono">{alert.reference}</span>
            </>
          ) : null}
        </p>
      </div>
    </section>
  );
}
