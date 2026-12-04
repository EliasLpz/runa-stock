import "server-only";

/** Punto de entrada **sólo de servidor** (FIX-2018) del borrado desde Super admin. */
export {
  checkAccountRemoval,
  planWorkspaceRemoval,
  purgeWorkspaceData,
  removeAccountData,
  removeWorkspace,
} from "./api/removal.server";
export type {
  AccountRemovalCheck,
  AccountSummary,
  WorkspaceRemovalPlan,
  WorkspaceRemovalReport,
} from "./api/removal.server";
export { workspaceUsage } from "./api/usage.server";
