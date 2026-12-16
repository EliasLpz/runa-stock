import type { Metadata } from "next";
import { LedgerScreen } from "./ledger-screen";

export const metadata: Metadata = { title: "Cobranza" };

export default function CuentasPage() {
  return <LedgerScreen />;
}
