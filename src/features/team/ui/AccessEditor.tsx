"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import {
  LOCATION_ROLE_DESCRIPTIONS,
  LOCATION_ROLE_LABELS,
  LOCATION_ROLES,
  locationKind,
  MAIN_LOCATION_ID,
  type LocationAccess,
  type LocationRole,
} from "@/entities/location";
import { matchesSearch } from "@/shared/lib/text";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Switch } from "@/shared/ui/switch";

const NONE = "none";

/** Con más ubicaciones que esto aparecen la búsqueda y el "a todos" (Ajustes 3). */
const MANY = 6;

export type EditableLocation = { locationId: string; name: string };

function RoleSelect({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: LocationRole | typeof NONE | undefined;
  onChange: (next: LocationRole | typeof NONE) => void;
  label: string;
  placeholder?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as LocationRole | typeof NONE)}>
      <SelectTrigger className="w-full sm:w-40" aria-label={label}>
        <SelectValue placeholder={placeholder} />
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
  );
}

/**
 * Rol por ubicación: una fila por ubicación que quien edita administra. Con muchos puntos (20,
 * 100) la lista tiene su propio scroll para que el botón de guardar siga a la vista, se busca, se
 * filtra a las que ya tienen acceso y se puede dar el mismo rol en todos los puntos de una vez.
 */
export function AccessEditor({
  locations,
  value,
  onChange,
}: {
  locations: EditableLocation[];
  value: LocationAccess;
  onChange: (next: LocationAccess) => void;
}) {
  const [search, setSearch] = useState("");
  const [onlyWithAccess, setOnlyWithAccess] = useState(false);
  // El selector de "a todos" vuelve a "Elegir rol" después de aplicarse.
  const [bulkKey, setBulkKey] = useState(0);
  const many = locations.length > MANY;
  const withAccess = locations.filter((location) => value[location.locationId]).length;

  function setRole(locationId: string, role: LocationRole | typeof NONE) {
    const next = { ...value };
    if (role === NONE) delete next[locationId];
    else next[locationId] = role;
    onChange(next);
  }

  const visible = locations.filter(
    (location) =>
      (!onlyWithAccess || value[location.locationId]) && matchesSearch(search, [location.name]),
  );
  // "A todos" aplica a los puntos que se ven (la principal se decide aparte).
  const bulkTargets = visible.filter((location) => location.locationId !== MAIN_LOCATION_ID);

  function setAll(role: LocationRole | typeof NONE) {
    const next = { ...value };
    for (const location of bulkTargets) {
      if (role === NONE) delete next[location.locationId];
      else next[location.locationId] = role;
    }
    onChange(next);
    setBulkKey((current) => current + 1);
  }

  return (
    <div className="flex min-h-0 flex-col gap-2">
      {many && (
        <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar ubicación"
              aria-label="Buscar ubicación"
              className="pl-8"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch checked={onlyWithAccess} onCheckedChange={setOnlyWithAccess} />
              <span>
                Sólo con acceso (<span className="font-mono">{withAccess}</span>)
              </span>
            </label>
            {bulkTargets.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">
                  {search || onlyWithAccess ? "A estos" : "A todos los puntos"}:
                </span>
                <RoleSelect
                  key={bulkKey}
                  value={undefined}
                  placeholder="Elegir rol"
                  label="Mismo rol para los puntos de la lista"
                  onChange={setAll}
                />
              </div>
            )}
          </div>
        </div>
      )}
      <ul
        className={
          many
            ? "flex max-h-[22rem] min-h-24 flex-col gap-1.5 overflow-y-auto overscroll-contain pr-1"
            : "flex flex-col gap-2"
        }
      >
        {visible.map((location) => {
          const role = value[location.locationId];
          return (
            <li
              key={location.locationId}
              className="flex flex-col gap-1.5 rounded-lg border border-border p-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium text-foreground">
                  {location.name}
                </span>
                {role && (
                  <span className="text-xs text-muted-foreground">
                    {LOCATION_ROLE_DESCRIPTIONS[locationKind(location.locationId)][role]}
                  </span>
                )}
              </div>
              <RoleSelect
                value={role ?? NONE}
                label={`Rol en ${location.name}`}
                onChange={(next) => setRole(location.locationId, next)}
              />
            </li>
          );
        })}
        {visible.length === 0 && (
          <li className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {onlyWithAccess && !search ? "Todavía sin acceso a ninguna." : "Sin resultados."}
          </li>
        )}
      </ul>
      {many && (
        <p className="text-xs text-muted-foreground">
          Con acceso en <span className="font-mono">{withAccess}</span> de{" "}
          <span className="font-mono">{locations.length}</span> ubicaciones.
          {withAccess > 0 && (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto px-1 py-0 text-xs"
              onClick={() => onChange({})}
            >
              Quitar todo
            </Button>
          )}
        </p>
      )}
    </div>
  );
}
