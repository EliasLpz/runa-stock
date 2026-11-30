import { REQUEST_CONDITIONS, type RequestLine } from "@/entities/branch-request";
import type { Condition } from "@/entities/inventory";

type Pick = { productId: string; name: string; condition: Condition };

const same = (a: Pick | RequestLine, b: Pick | RequestLine) =>
  a.productId === b.productId && a.condition === b.condition;

/** Agrega una pieza de lo elegido (o una más si ya estaba). Lo que está en reparación no se pide. */
export function addRequestLine(lines: RequestLine[], item: Pick): RequestLine[] {
  if (!(REQUEST_CONDITIONS as readonly string[]).includes(item.condition)) return lines;
  const existing = lines.find((line) => same(line, item));
  if (existing) return setRequestQty(lines, existing, existing.qty + 1);
  return [
    ...lines,
    {
      productId: item.productId,
      productName: item.name,
      condition: item.condition as RequestLine["condition"],
      qty: 1,
    },
  ];
}

/** Cambia la cantidad; en 0 la quita. */
export function setRequestQty(
  lines: RequestLine[],
  target: RequestLine,
  qty: number,
): RequestLine[] {
  if (qty <= 0) return lines.filter((line) => !same(line, target));
  return lines.map((line) => (same(line, target) ? { ...line, qty: Math.min(qty, 10_000) } : line));
}
