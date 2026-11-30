import type { Metadata } from "next";
import { LedgerScreen } from "./ledger-screen";

export const metadata: Metadata = { title: "Cuentas" };

export default function CuentasPage() {
  return <LedgerScreen />;
}
