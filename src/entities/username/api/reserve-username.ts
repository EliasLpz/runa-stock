import { doc, getDoc, runTransaction, type FirestoreError } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { logger } from "@/shared/lib/logger";

function getUsernameDocRef(slug: string) {
  return doc(firestore, "usernames", slug);
}

function isAlreadyExists(error: unknown): boolean {
  return (error as Partial<FirestoreError> | null)?.code === "already-exists";
}

/**
 * Reserva atómicamente el primer candidato libre de la lista (Fase 60.1): la unicidad la
 * garantiza la transacción de Firestore (lectura + escritura condicional del mismo doc), no
 * una verificación en memoria que siempre puede perder una carrera entre dos altas simultáneas.
 *
 * Idempotente para el mismo `uid` — un re-login que vuelva a pedir el mismo candidato ya
 * reservado por esta cuenta lo devuelve tal cual, sin consumir uno nuevo — y nunca le quita una
 * reserva a otro dueño: si el doc existe con `ownerId` distinto, pasa al siguiente candidato.
 *
 * Si entre la lectura de la transacción y el commit alguien más crea el mismo doc, Firestore
 * responde `already-exists`, que el SDK NO reintenta solo: sin el `catch` el error se propagaba
 * sin caer al siguiente candidato (bug real de Runa Forge con reintentos de socket).
 */
export async function reserveUsername(candidates: string[], uid: string): Promise<string> {
  for (const candidate of candidates) {
    const ref = getUsernameDocRef(candidate);
    try {
      const claimed = await runTransaction(firestore, async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) {
          transaction.set(ref, { username: candidate, ownerId: uid, createdAt: Date.now() });
          return true;
        }
        return snapshot.data().ownerId === uid;
      });
      if (claimed) return candidate;
    } catch (error) {
      if (!isAlreadyExists(error)) {
        logger.actionError("reserveUsername", error, { candidate });
        throw error;
      }
      logger.ignored(
        "reserveUsername",
        error,
        "otro escritor ganó la reserva: se relee fuera de la transacción",
      );
      // Se releé fuera de la transacción: si el dueño resultó ser esta misma cuenta (la
      // escritura propia sí llegó, sólo se perdió el ack), el candidato es válido igual; si es
      // de otra cuenta, se prueba el siguiente sin reclamar una reserva ajena.
      const snapshot = await getDoc(ref);
      if (snapshot.exists() && snapshot.data().ownerId === uid) return candidate;
    }
  }

  throw new Error("No se pudo reservar ningún username: todos los candidatos están tomados.");
}
