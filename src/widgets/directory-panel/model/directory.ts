import { personRoleLabel, personRoles, type Person, type PersonRole } from "@/entities/person";

export type DirectoryFilter = PersonRole | "contact" | "all";

export const DIRECTORY_FILTER_LABELS: Record<DirectoryFilter, string> = {
  all: "Todos",
  customer: "Clientes",
  supplier: "Proveedores y técnicos",
  manager: "Encargados",
  partner: "Socios",
  contact: "Sólo contacto",
};

/** Insignias de una ficha: "Cliente · Punto Norte, Plaza", "Técnico", "Encargado"… o
 * "Contacto". */
export function directoryTags(person: Person, locationName: (id: string) => string): string[] {
  const roles = personRoles(person);
  if (roles.length === 0) return ["Contacto"];
  return roles.map((role) =>
    role === "customer" && person.customerLocationIds.length > 0
      ? `Cliente · ${person.customerLocationIds.map(locationName).join(", ")}`
      : personRoleLabel(person, role),
  );
}

export function matchesDirectoryFilter(person: Person, filter: DirectoryFilter): boolean {
  if (filter === "all") return true;
  if (filter === "contact") return personRoles(person).length === 0;
  return person[filter];
}

/** Lo que se busca de cada ficha: nombre, papeles, teléfono (con o sin espacios), correo, etc. */
export function directorySearchFields(person: Person, tags: string[]): (string | null)[] {
  return [
    person.name,
    ...tags,
    person.contactPerson,
    person.phone,
    person.phone?.replace(/\D/g, "") ?? null,
    person.email,
    person.address,
    person.notes,
  ];
}
