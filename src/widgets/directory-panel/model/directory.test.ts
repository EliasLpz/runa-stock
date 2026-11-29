import { describe, expect, it } from "vitest";
import type { Contact } from "@/entities/contact";
import type { Customer } from "@/entities/customer";
import type { Supplier } from "@/entities/supplier";
import { matchesSearch } from "@/shared/lib/text";
import { buildDirectory, directorySearchFields } from "./directory";

const customer: Customer = {
  id: "c1",
  name: "Zulema Ruiz",
  phone: "55 1111 2222",
  email: null,
  address: null,
  discountPct: null,
  discountReason: null,
  notes: null,
  locationId: "norte",
  createdAt: 1,
  archivedAt: null,
};
const supplier: Supplier = {
  id: "s1",
  name: "Mayorista Centro",
  type: "vendor",
  contact: "Luis",
  phone: null,
  email: "ventas@mayorista.com",
  address: "Av. Central 10",
  notes: null,
  createdAt: 1,
  archivedAt: null,
};
const contact: Contact = {
  id: "k1",
  name: "Ana Torres",
  role: "manager",
  phone: "33-4444-5555",
  email: null,
  address: null,
  notes: "Abre a las 10",
  createdAt: 1,
  archivedAt: 5,
};

describe("directorio", () => {
  const entries = buildDirectory([customer], [supplier], [contact], (id) =>
    id === "norte" ? "Punto Norte" : "Principal",
  );

  it("junta las tres libretas ordenadas por nombre, con su etiqueta", () => {
    expect(entries.map((entry) => [entry.kind, entry.name, entry.tag])).toEqual([
      ["contact", "Ana Torres", "Encargado"],
      ["supplier", "Mayorista Centro", "Proveedor"],
      ["customer", "Zulema Ruiz", "Cliente · Punto Norte"],
    ]);
    expect(entries[0]?.archived).toBe(true);
  });

  it("encuentra por teléfono con o sin separadores, por persona y por notas", () => {
    const find = (query: string) =>
      entries.filter((entry) => matchesSearch(query, directorySearchFields(entry)))[0]?.id;
    expect(find("3344445555")).toBe("k1");
    expect(find("55 1111")).toBe("c1");
    expect(find("luis")).toBe("s1");
    expect(find("abre")).toBe("k1");
  });
});
