import "server-only";

/** Punto de entrada **sólo de servidor** del inventario (FIX-2018). */
export { InventoryError } from "./model/errors";
export { layerDocId, LayerBook, queryLayerIds, splitByQty, type Portion } from "./server/layers";
export {
  assertAvailable,
  loadQuantityProduct,
  MAX_UNITS_PER_REQUEST,
  MISSING_LAYER_WARNING,
  productLabel,
  reclassifyPieces,
  unitKey,
  writeMovement,
  writeMovementCost,
  writeOffPieces,
  type Actor,
  type PieceTarget,
} from "./server/operations";
export {
  inventoryRefs,
  num,
  readMany,
  shortId,
  text,
  type Data,
  type InventoryRefs,
} from "./server/refs";
export { StockBook, type SellableChange, type StockKey } from "./server/stock";
export {
  checkLowStock,
  lowStockAlertId,
  lowStockDigestEmail,
  sendLowStockDigests,
  withLowStockCheck,
} from "./server/low-stock";
export {
  LOST_IN_REPAIR_REASON,
  returnFromRepair,
  sendToRepair,
  setRepairCost,
} from "./server/repairs";
export {
  AVAILABLE_CONDITIONS,
  loadMainAvailability,
  type AvailabilityRow,
} from "./server/availability";
