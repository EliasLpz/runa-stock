import { auth } from "./firebase";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * `fetch` a una ruta propia (`/api/*`) con el ID token vigente como `Authorization: Bearer`. Es el
 * único canal de autenticación con el servidor (no hay cookies de sesión). Lanza `ApiError` con el
 * mensaje que devolvió la ruta (`{ error }`) para que la UI lo muestre tal cual.
 */
export async function authedFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new ApiError("No hay sesión", 401);

  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, headers });
  const payload = (await response.json().catch(() => ({}))) as { error?: unknown } & T;
  if (!response.ok) {
    const message = typeof payload.error === "string" ? payload.error : `Error ${response.status}`;
    throw new ApiError(message, response.status);
  }
  return payload;
}
