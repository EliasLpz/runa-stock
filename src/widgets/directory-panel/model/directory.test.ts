import { describe, expect, it } from "vitest";
import { personSchema, type Person } from "@/entities/person";
import { matchesSearch } from "@/shared/lib/text";
import { directorySearchFields, directoryTags, matchesDirectoryFilter } from "./directory";

const person = (data: Record<string, unknown>): Person =>
  personSchema.parse({ createdAt: 1, ...data });

const zulema = person({
  id: "c1",
  name: "Zulema Ruiz",
  phone: "55 1111 2222",
  customer: true,
  customerLocationIds: ["norte"],
  manager: true,
});
const mayorista = person({
  id: "s1",
  name: "Mayorista Centro",
  supplier: true,
  supplierType: "repair",
  contactPerson: "Luis",
  email: "ventas@mayorista.com",
});
const ana = person({ id: "k1", name: "Ana Torres", phone: "33-4444-5555", notes: "Abre a las 10" });

const locationName = (id: string) => (id === "norte" ? "Punto Norte" : "Principal");

describe("directorio", () => {
  it("una ficha enseña todos sus papeles; sin papeles es contacto", () => {
    expect(directoryTags(zulema, locationName)).toEqual(["Cliente · Punto Norte", "Encargado"]);
    expect(directoryTags(mayorista, locationName)).toEqual(["Técnico"]);
    expect(directoryTags(ana, locationName)).toEqual(["Contacto"]);
  });

  it("filtra por papel: la misma ficha sale en cada uno de los suyos", () => {
    expect(matchesDirectoryFilter(zulema, "customer")).toBe(true);
    expect(matchesDirectoryFilter(zulema, "manager")).toBe(true);
    expect(matchesDirectoryFilter(zulema, "supplier")).toBe(false);
    expect(matchesDirectoryFilter(ana, "contact")).toBe(true);
    expect(matchesDirectoryFilter(zulema, "contact")).toBe(false);
  });

  it("encuentra por teléfono con o sin separadores, por persona y por notas", () => {
    const all = [zulema, mayorista, ana];
    const find = (query: string) =>
      all.find((entry) =>
        matchesSearch(query, directorySearchFields(entry, directoryTags(entry, locationName))),
      )?.id;
    expect(find("3344445555")).toBe("k1");
    expect(find("55 1111")).toBe("c1");
    expect(find("luis")).toBe("s1");
    expect(find("abre")).toBe("k1");
    expect(find("punto norte")).toBe("c1");
  });
});
