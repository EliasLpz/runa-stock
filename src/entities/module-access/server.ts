import "server-only";

/** Punto de entrada **sólo de servidor** (FIX-2018): lo puro del modelo, sin hooks de cliente. */
export {
  BLOCKABLE_MODULES,
  isModuleFlagOn,
  MAX_BLOCK_NOTE_LENGTH,
  MODULE_FLAG,
  MODULE_LABELS,
  parseBlockedModules,
} from "./model/module-access";
