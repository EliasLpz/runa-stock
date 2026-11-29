"use client";

import {
  LOCATION_ROLE_DESCRIPTIONS,
  LOCATION_ROLE_LABELS,
  LOCATION_ROLES,
  locationKind,
  type LocationAccess,
  type LocationRole,
} from "@/entities/location";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

const NONE = "none";

export type EditableLocation = { locationId: string; name: string };

/** Rol por ubicación: una fila por ubicación que quien edita administra. */
export function AccessEditor({
  locations,
  value,
  onChange,
}: {
  locations: EditableLocation[];
  value: LocationAccess;
  onChange: (next: LocationAccess) => void;
}) {
  function setRole(locationId: string, role: LocationRole | typeof NONE) {
    const next = { ...value };
    if (role === NONE) delete next[locationId];
    else next[locationId] = role;
    onChange(next);
  }

  return (
    <ul className="flex flex-col gap-2">
      {locations.map((location) => {
        const role = value[location.locationId];
        return (
          <li
            key={location.locationId}
            className="flex flex-col gap-1.5 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium text-foreground">{location.name}</span>
              {role && (
                <span className="text-xs text-muted-foreground">
                  {LOCATION_ROLE_DESCRIPTIONS[locationKind(location.locationId)][role]}
                </span>
              )}
            </div>
            <Select
              value={role ?? NONE}
              onValueChange={(next) =>
                setRole(location.locationId, next as LocationRole | typeof NONE)
              }
            >
              <SelectTrigger className="w-full sm:w-40" aria-label={`Rol en ${location.name}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sin acceso</SelectItem>
                {LOCATION_ROLES.map((option) => (
                  <SelectItem key={option} value={option}>
                    {LOCATION_ROLE_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </li>
        );
      })}
    </ul>
  );
}
