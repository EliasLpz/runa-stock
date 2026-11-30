import { generateSlug } from "@/shared/lib/slugify";
import { isReservedUsername } from "../model/reserved";

const MIN_USERNAME_LENGTH = 3;
/** Con el sufijo más largo (`-{8}`) el slug queda en 40, el tope de `firestore.rules`. */
const MAX_BASE_LENGTH = 31;

type BuildUsernameCandidatesInput = {
  email: string | null;
  displayName: string | null;
  uid: string;
};

/**
 * Lista PURA (sin Firestore, testeable) de candidatos de username en orden de preferencia
 * (Fase 60.1). El sufijo de desempate es siempre determinista, derivado del `uid` — nunca
 * aleatorio ni un contador `-2/-3` — para que el resultado sea reproducible sin depender de en
 * qué orden se procesen las cuentas. Esa reproducibilidad nació para la migración offline de
 * cuentas legadas (borrada en la Fase 73, junto al resto de scripts que el borrado de la base
 * dejó sin datos que migrar) y se queda porque sigue siendo la propiedad que hace que dos altas
 * simultáneas con el mismo slug base no se pisen.
 *
 * El correo tiene prioridad sobre `displayName` como fuente del slug: es el identificador
 * estable de la cuenta, mientras que `displayName` es texto libre que dos cuentas de un mismo
 * dueño (o de personas distintas con el mismo nombre) suelen compartir tal cual — lo que antes
 * producía el mismo slug base para cuentas que deberían distinguirse por su correo real. El
 * local-part del correo pasa por el mismo `generateSlug` que cualquier otra fuente, así que un
 * punto interno se convierte en guion igual que cualquier otro separador (Ej.:
 * "runa.forge@gmail.com" -> "runa-forge"), sin tratamiento especial.
 *
 * Candidatos reservados (`RESERVED_USERNAMES`) se descartan de la lista — nunca se ofrecen,
 * ni como base ni sufijados — dejando que `reserveUsername` pruebe el siguiente. El último
 * candidato (`usuario-{uid8}`) nunca es reservado ni puede quedar bajo la longitud mínima, así
 * que la lista jamás vuelve vacía.
 */
export function buildUsernameCandidates({
  email,
  displayName,
  uid,
}: BuildUsernameCandidatesInput): string[] {
  // Sufijos en minúsculas: un uid de Firebase mezcla mayúsculas y el slug va en la URL y en
  // `firestore.rules` (que exige `^[a-z0-9-]+$`).
  const uidPart = uid.toLowerCase();
  const emailLocalPart = email?.split("@")[0] || "";
  // El local-part manda apenas tiene algún caracter, aunque termine slugificando a nada (p.ej.
  // "...@x.com") — el email siempre gana sobre displayName cuando existe, aunque no aporte
  // caracteres alfanuméricos utilizables.
  const source = emailLocalPart || displayName?.trim() || uidPart.slice(0, 8);
  const baseSlugRaw = generateSlug(source);
  const baseSlug =
    baseSlugRaw.length >= MIN_USERNAME_LENGTH
      ? baseSlugRaw.slice(0, MAX_BASE_LENGTH).replace(/-+$/, "")
      : `usuario-${uidPart.slice(0, 8)}`;

  const candidates = [
    baseSlug,
    `${baseSlug}-${uidPart.slice(0, 4)}`,
    `${baseSlug}-${uidPart.slice(0, 8)}`,
    `usuario-${uidPart.slice(0, 8)}`,
  ];

  return candidates.filter((candidate) => !isReservedUsername(candidate));
}
