import { version } from "../../../package.json";

/**
 * La versión completa de `package.json` (`1.0.0` desde el release del 30-nov-2026). Es la que distingue un despliegue de otro en
 * los registros: un hotfix `x.y.1` tiene que verse distinto de `x.y.0`. Sale de `npm version`
 * en el release (CLAUDE.md § Flujo de ramas), nunca se escribe a mano.
 */
export const APP_VERSION_FULL = version;

/** Sólo `major.minor`: es la que ve el usuario en la marca. El patch no le dice nada. */
export const APP_VERSION = version.split(".").slice(0, 2).join(".");
