"use client";

import { useNow } from "@/shared/hooks/useNow";
import {
  monthPeriod,
  PERIODS,
  rangePeriod,
  yearPeriod,
  type Period,
  type PresetPeriod,
} from "@/shared/lib/periods";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

type Mode = PresetPeriod | "pick-month" | "pick-year" | "pick-range";

const CUSTOM_MODES: Array<{ value: Mode; label: string }> = [
  { value: "pick-month", label: "Un mes…" },
  { value: "pick-year", label: "Un año…" },
  { value: "pick-range", label: "Entre fechas…" },
];

/** Años que se ofrecen: del actual hacia atrás. Un negocio nuevo no tiene más historia que esta. */
const YEARS_BACK = 6;

function modeOf(period: Period): Mode {
  if (period.startsWith("m:")) return "pick-month";
  if (period.startsWith("y:")) return "pick-year";
  if (period.startsWith("r:")) return "pick-range";
  return period as PresetPeriod;
}

function isoDay(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Periodo de reportes y estados de cuenta: los atajos de siempre más un mes concreto, un año o un
 * rango de fechas (Ajustes 2). El concreto se elige al lado, con el control nativo del teléfono.
 */
export function PeriodSelect({
  value,
  onChange,
}: {
  value: Period;
  onChange: (p: Period) => void;
}) {
  const now = useNow();
  const mode = modeOf(value);

  function handleMode(next: Mode) {
    const today = new Date();
    if (next === "pick-month") onChange(monthPeriod(today.getFullYear(), today.getMonth()));
    else if (next === "pick-year") onChange(yearPeriod(today.getFullYear()));
    else if (next === "pick-range") {
      onChange(
        rangePeriod(isoDay(new Date(today.getFullYear(), today.getMonth(), 1)), isoDay(today)),
      );
    } else onChange(next);
  }

  const currentYear = now > 0 ? new Date(now).getFullYear() : Number(value.slice(2, 6)) || 2026;
  const selectedYear = mode === "pick-year" ? value.slice(2) : "";
  const years = Array.from({ length: YEARS_BACK }, (_, index) => String(currentYear - index));
  if (selectedYear && !years.includes(selectedYear)) years.push(selectedYear);
  const [rangeFrom = "", rangeTo = ""] = mode === "pick-range" ? value.slice(2).split(":") : [];

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <Select value={mode} onValueChange={(next) => handleMode(next as Mode)}>
        <SelectTrigger className="w-full sm:w-44" aria-label="Periodo">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PERIODS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
          {CUSTOM_MODES.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {mode === "pick-month" && (
        <Input
          type="month"
          aria-label="Mes"
          className="w-full font-mono sm:w-44"
          value={value.slice(2)}
          onChange={(event) => {
            const match = /^(\d{4})-(\d{2})$/.exec(event.target.value);
            if (match) onChange(monthPeriod(Number(match[1]), Number(match[2]) - 1));
          }}
        />
      )}

      {mode === "pick-year" && (
        <Select value={selectedYear} onValueChange={(year) => onChange(yearPeriod(Number(year)))}>
          <SelectTrigger className="w-full font-mono sm:w-28" aria-label="Año">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {years.map((year) => (
              <SelectItem key={year} value={year} className="font-mono">
                {year}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {mode === "pick-range" && (
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Input
            type="date"
            aria-label="Desde"
            className="min-w-0 flex-1 font-mono sm:w-40 sm:flex-none"
            value={rangeFrom}
            max={rangeTo || undefined}
            onChange={(event) => {
              if (event.target.value) onChange(rangePeriod(event.target.value, rangeTo));
            }}
          />
          <span className="text-sm text-muted-foreground">a</span>
          <Input
            type="date"
            aria-label="Hasta"
            className="min-w-0 flex-1 font-mono sm:w-40 sm:flex-none"
            value={rangeTo}
            min={rangeFrom || undefined}
            onChange={(event) => {
              if (event.target.value) onChange(rangePeriod(rangeFrom, event.target.value));
            }}
          />
        </div>
      )}
    </div>
  );
}
