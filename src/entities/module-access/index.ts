export { useModuleAccess } from "./lib/useModuleAccess";
export {
  BLOCKABLE_MODULES,
  isModuleFlagOn,
  isModuleOpen,
  MAX_BLOCK_NOTE_LENGTH,
  MODULE_FLAG,
  MODULE_GROUPS,
  MODULE_LABELS,
  parseBlockedModules,
  resolveModuleBlock,
  UNBLOCKABLE_MODULES,
} from "./model/module-access";
export type { ModuleBlockReason, ResolveModuleBlockInput } from "./model/module-access";
