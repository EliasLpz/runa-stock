"use client";

import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useState } from "react";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { HEALTH_CHECKS, type CheckResult, type HealthCheck } from "../model/checks";

type Outcome = CheckResult & { at: number };

/**
 * `/admin` → Pruebas (fase 2): una tarjeta por prueba de salud, con su botón y el último resultado.
 * Las pruebas viven en `model/checks.ts`; este panel no sabe de ninguna en particular.
 */
export function HealthChecksPanel() {
  const [running, setRunning] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [choices, setChoices] = useState<Record<string, string>>({});

  async function run(check: HealthCheck) {
    setRunning(check.id);
    let result: CheckResult;
    try {
      result = await check.run(choices[check.id] ?? check.options?.[0]?.value);
    } catch (error) {
      result = {
        ok: false,
        summary: error instanceof Error ? error.message : "No se pudo hacer la prueba",
      };
    }
    setOutcomes((current) => ({ ...current, [check.id]: { ...result, at: Date.now() } }));
    setRunning(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Comprueba que cada pieza de la plataforma funciona sin pasar por un flujo. Lo que mandan
        estas pruebas va marcado como prueba.
      </p>
      <ul className="grid gap-3 md:grid-cols-2">
        {HEALTH_CHECKS.map((check) => {
          const Icon = check.icon;
          const outcome = outcomes[check.id];
          return (
            <li
              key={check.id}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div className="flex flex-col gap-1">
                <h2 className="font-medium text-foreground">{check.title}</h2>
                <p className="text-sm text-muted-foreground">{check.description}</p>
              </div>
              {check.options && (
                <Select
                  value={choices[check.id] ?? check.options[0]?.value}
                  onValueChange={(value) =>
                    setChoices((current) => ({ ...current, [check.id]: value }))
                  }
                >
                  <SelectTrigger
                    className="w-full sm:w-72"
                    aria-label={`Variante de ${check.title}`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {check.options.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Button
                variant="outline"
                className="self-start"
                disabled={running !== null}
                onClick={() => void run(check)}
              >
                {running === check.id ? <Loader2 className="animate-spin" /> : <Icon />}
                {check.actionLabel}
              </Button>
              {outcome && (
                <p
                  className={cn(
                    "flex items-start gap-2 text-sm",
                    outcome.ok ? "text-foreground" : "text-destructive",
                  )}
                  role="status"
                >
                  {outcome.ok ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary-text" />
                  ) : (
                    <XCircle className="mt-0.5 size-4 shrink-0" />
                  )}
                  <span>
                    {outcome.summary}{" "}
                    <span className="font-mono text-xs text-muted-foreground">
                      {new Date(outcome.at).toLocaleTimeString("es-MX")}
                    </span>
                  </span>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
