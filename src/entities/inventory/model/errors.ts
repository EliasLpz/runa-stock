/** Error de negocio con su status HTTP; las rutas lo devuelven tal cual (`{ error }`). */
export class InventoryError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "InventoryError";
  }
}
