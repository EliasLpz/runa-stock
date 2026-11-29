import { z } from "zod";

/** Colección raíz `usernames/{slug}`: el doc id ES el slug. La unicidad la impone Firestore (un
 * `create` sólo tiene éxito si el doc no existe), no una verificación en memoria. Es el primer
 * segmento de la URL del panel de cada bodega. */
export const usernameReservationSchema = z.object({
  username: z.string().min(1),
  ownerId: z.string().min(1),
  createdAt: z.number(),
});

export type UsernameReservation = z.infer<typeof usernameReservationSchema>;
