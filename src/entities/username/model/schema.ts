import { z } from "zod";

/** Colección raíz `usernames/{slug}`: el doc id ES el slug. La unicidad la impone Firestore (un
 * `create` sólo tiene éxito si el doc no existe), no una verificación en memoria. Es el primer
 * segmento de la URL del panel de cada bodega. */
export const usernameReservationSchema = z.object({
  username: z.string().min(1),
  ownerId: z.string().min(1),
  createdAt: z.number(),
  /**
   * Ajustes 5: al cambiar el enlace de una bodega, el viejo NO se libera; queda a nombre de la
   * misma bodega apuntando al nuevo, para que los enlaces ya compartidos sigan llegando (y nunca a
   * la tienda de otro). `null`/ausente: es el enlace vigente.
   */
  aliasOf: z.string().nullable().optional(),
});

export type UsernameReservation = z.infer<typeof usernameReservationSchema>;
