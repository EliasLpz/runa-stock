import type { PieceSelection } from "@/features/inventory";

export type PieceAction = "reclassify" | "repair" | "writeOff";

export type ActionRequest = { action: PieceAction; selection: PieceSelection };
