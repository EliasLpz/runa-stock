/**
 * Banderas globales de `appConfig/featureFlags` (las edita el super admin). Fase 0 sólo deja el
 * contrato para `assertFeatureEnabled`; el panel y los overrides por bodega (`featureOverrides`)
 * llegan en la Fase 15.
 *
 * `requireWorkspaceApproval` (D-9): una bodega nueva nace `pending` hasta que el super admin la
 * aprueba. Encendida por default.
 */
export type FeatureFlags = {
  requireWorkspaceApproval: boolean;
};

export type FeatureFlagKey = keyof FeatureFlags;

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  requireWorkspaceApproval: true,
};
