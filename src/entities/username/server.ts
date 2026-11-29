/**
 * Punto de entrada **sólo de servidor** de la entidad (FIX-2018). Va aparte de `index.ts`: el
 * barril lo importan componentes de cliente, y un `import "server-only"` ahí rompería el bundle.
 */
export { resolveUsernameOwnerOnServer } from "./api/resolve-username.server";
