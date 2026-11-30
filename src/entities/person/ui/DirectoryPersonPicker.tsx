"use client";

import { BookUser } from "lucide-react";
import { Combobox } from "@/shared/ui/combobox";
import { Label } from "@/shared/ui/label";
import { usePeople } from "../lib/usePeople";
import { PERSON_ROLE_LABELS, personRoles, type Person, type PersonRole } from "../model/schema";

/**
 * "¿Ya está en el Directorio?" (sexta tanda de ajustes): al dar de alta un cliente o un proveedor,
 * el admin de la principal elige una ficha que ya existe y sólo se le suma el papel, en vez de
 * duplicar a la persona. Lista las fichas activas que todavía no tienen ese papel.
 * `workspaceId: null` no lee nada (quien no es admin de la principal no puede leer el Directorio).
 */
export function DirectoryPersonPicker({
  workspaceId,
  role,
  value,
  onChange,
  id = "directory-person",
  exclude,
}: {
  workspaceId: string | null;
  /** El papel que se va a sumar: las fichas que ya lo tienen no salen. */
  role: PersonRole;
  value: Person | null;
  onChange: (person: Person | null) => void;
  id?: string;
  /** Quién no sale. Por omisión, quien ya tiene el papel; un cliente puede serlo en varios lugares
   * y sólo se quita a quien ya lo es en esta ubicación. */
  exclude?: (person: Person) => boolean;
}) {
  const { people, isLoading } = usePeople(workspaceId);
  if (!workspaceId) return null;
  const skip = exclude ?? ((person: Person) => person[role]);
  const candidates = people.filter((person) => !person.archivedAt && !skip(person));
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-dashed border-border bg-muted/40 p-3">
      <Label htmlFor={id} className="flex items-center gap-1.5">
        <BookUser className="size-4 text-muted-foreground" aria-hidden />
        ¿Ya está en el Directorio?
      </Label>
      <Combobox
        id={id}
        value={value?.id ?? null}
        onChange={(personId) =>
          onChange(candidates.find((person) => person.id === personId) ?? null)
        }
        noneLabel="No, es nuevo"
        placeholder={
          isLoading
            ? "Cargando el Directorio…"
            : candidates.length
              ? "Elige la ficha o deja que sea nuevo"
              : "Nadie más en el Directorio"
        }
        searchPlaceholder="Nombre, teléfono o correo"
        emptyText="Nadie con eso en el Directorio"
        options={candidates.map((person) => ({
          value: person.id,
          label: person.name,
          description:
            [
              personRoles(person)
                .map((personRole) => PERSON_ROLE_LABELS[personRole])
                .join(", ") || "Contacto",
              person.phone,
            ]
              .filter(Boolean)
              .join(" · ") || null,
          keywords: [person.phone?.replace(/\D/g, ""), person.email],
        }))}
      />
      <p className="text-xs text-muted-foreground">
        {value
          ? `Se usa la ficha de ${value.name}: sólo se le suma el papel de ${PERSON_ROLE_LABELS[
              role
            ].toLowerCase()}. Lo que cambies abajo se guarda en su ficha.`
          : "Si ya está en el Directorio con otro papel o como contacto, elígela para no duplicarla."}
      </p>
    </div>
  );
}
