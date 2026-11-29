"use client";

import { MapPin } from "lucide-react";
import { LOCATION_ROLE_LABELS, useActiveLocation } from "@/entities/location";
import { Combobox } from "@/shared/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

/**
 * Selector de ubicación activa en el topbar. Con una sola ubicación sólo muestra el nombre; con
 * muchas, se busca.
 */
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

  // Con muchos puntos (20, 100) la lista se busca en vez de recorrerse.
  if (options.length >= 8) {
    return (
      <Combobox
        size="sm"
        className="w-auto max-w-56"
        aria-label="Ubicación activa"
        icon={<MapPin className="size-4 shrink-0" aria-hidden />}
        value={locationId}
        onChange={(next) => {
          if (next) setLocation(next);
        }}
        searchPlaceholder="Buscar ubicación"
        emptyText="Ninguna ubicación con ese nombre"
        options={options.map((option) => ({
          value: option.locationId,
          label: option.name,
          description: LOCATION_ROLE_LABELS[option.role],
        }))}
      />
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
