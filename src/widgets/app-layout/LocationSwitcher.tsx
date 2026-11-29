"use client";

import { MapPin } from "lucide-react";
import { LOCATION_ROLE_LABELS, useActiveLocation } from "@/entities/location";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

/** Selector de ubicación activa en el topbar. Con una sola ubicación sólo muestra el nombre. */
export function LocationSwitcher() {
  const { locationId, options, setLocation } = useActiveLocation();
  if (!locationId) return null;

  if (options.length === 1) {
    return (
      <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
        <MapPin className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{options[0]?.name}</span>
      </span>
    );
  }

  return (
    <Select value={locationId} onValueChange={setLocation}>
      <SelectTrigger size="sm" className="max-w-56 min-w-0" aria-label="Ubicación activa">
        <MapPin className="size-4 shrink-0" aria-hidden />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.locationId} value={option.locationId}>
            <span className="truncate">{option.name}</span>
            <span className="ml-2 text-xs text-muted-foreground">
              {LOCATION_ROLE_LABELS[option.role]}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
