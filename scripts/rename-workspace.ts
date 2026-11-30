/**
 * Cambia el enlace (y si se pide, el nombre) de una bodega **saltándose la lista de enlaces
 * reservados**. Es sólo para el dueño de la plataforma: el caso que lo pidió es su propia bodega
 * con el enlace `runa-stock`, que `RESERVED_USERNAMES` le niega a cualquier cliente para que nadie
 * se haga pasar por la plataforma.
 *
 * Usa `renameWorkspaceIdentity`, la misma transacción del botón del admin, así que mueve todo junto:
 * `usernames/` (el enlace viejo queda como alias que redirige), `workspaces/{id}`, `users/` del
 * dueño, la caché de membresías de su gente y el `workspaceSlug` de sus tiendas. No gasta el cambio
 * de identidad de la bodega.
 *
 *   npm run bodega:enlace -- runa-stock                        → la bodega de INITIAL_ADMIN_EMAIL
 *   npm run bodega:enlace -- runa-stock --bodega <enlace>      → otra bodega, por su enlace actual
 *   npm run bodega:enlace -- runa-stock --nombre "Runa Stock"  → también cambia el nombre
 *
 * Contra un proyecto real pide `--yes`; sin él sólo dice qué haría (las mismas guardas que la
 * siembra).
 */
import { renameWorkspaceIdentity } from "@/entities/workspace/api/identity.server";
import { validateUsername } from "@/entities/username/lib/validate-username";
import { getAdminAuth, getAdminFirestore } from "@/shared/api/firebase-admin";
import { generateSlug } from "@/shared/lib/slugify";

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

async function main() {
  const args = process.argv.slice(2);
  const raw = args.find(
    (arg, index) => !arg.startsWith("--") && !["--bodega", "--nombre"].includes(args[index - 1]),
  );
  if (!raw) fail("Falta el enlace nuevo: npm run bodega:enlace -- runa-stock");
  const slug = validateUsername(raw);
  // Lo reservado es justo lo que este script deja pasar; lo demás (largo, corto) sigue valiendo.
  const username = slug.ok
    ? slug.username
    : slug.reason === "reserved"
      ? generateSlug(raw)
      : fail(slug.message);

  const db = getAdminFirestore();
  const auth = getAdminAuth();
  if (!db || !auth) fail("Sin NEXT_PUBLIC_FIREBASE_PROJECT_ID ni credenciales de Admin.");

  const current = option("--bodega");
  let workspaceId: string;
  if (current) {
    const owner = (await db.doc(`usernames/${current}`).get()).data()?.ownerId;
    if (typeof owner !== "string") fail(`No hay ninguna bodega con el enlace "${current}".`);
    workspaceId = owner;
  } else {
    const email = process.env.INITIAL_ADMIN_EMAIL?.trim();
    if (!email) fail("Sin INITIAL_ADMIN_EMAIL en .env.local; usa --bodega <enlace-actual>.");
    const user = await auth.getUserByEmail(email).catch(() => null);
    if (!user) fail("No hay ninguna cuenta con el correo de INITIAL_ADMIN_EMAIL.");
    workspaceId = user.uid; // La bodega de un dueño tiene su mismo id (wid == uid).
  }

  const workspace = (await db.doc(`workspaces/${workspaceId}`).get()).data();
  if (!workspace) fail("Esa cuenta no tiene bodega propia; usa --bodega <enlace-actual>.");
  const name = option("--nombre")?.trim() || String(workspace.name ?? "");
  const target = process.env.FIRESTORE_EMULATOR_HOST
    ? `emulador ${process.env.FIRESTORE_EMULATOR_HOST}`
    : `proyecto ${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}`;
  console.log(
    `bodega:enlace → ${target}\n"${workspace.name}": ${workspace.username} → ${username}` +
      (name !== workspace.name ? `, nombre → "${name}"` : ""),
  );
  if (!process.env.FIRESTORE_EMULATOR_HOST && !process.argv.includes("--yes")) {
    console.log("Para hacerlo de verdad, repite el comando con --yes al final.");
    return;
  }

  const result = await renameWorkspaceIdentity(db, {
    workspaceId,
    name,
    username,
    consumesQuota: false,
  });
  if (!result.ok) fail(result.error);
  console.log(`✓ Listo: /${result.username}. El enlace viejo redirige al nuevo.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
