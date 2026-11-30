/**
 * Siembra de datos, único punto de entrada (patrón de Runa Forge, Fase 73; Fase 16).
 *
 * - `demo`: "Bodega Demo" (`seed-demo`) con dos puntos, compras por pieza y un lote surtido con
 *   merma, asignaciones a crédito y a consignación, ventas en los tres lugares, un abono, deuda y pedidos de la tienda.
 * - `e2e`: "Bodega E2E" (`seed-e2e`) con lo que esperan los specs de `e2e/`.
 * - `presentacion`: "Bodega Muestra" (`seed-presentacion`) para enseñar el sistema: dueño, encargada
 *   de un punto, ayudante de bodega y alguien con rol distinto en tres puntos; siete puntos, más de
 *   cien productos, lotes surtidos de Steren, merma y dos meses de historia.
 *
 * Todo es ficticio (correos `@example.com`). Se escribe con el Admin SDK y con las mismas
 * funciones de servidor que usan las rutas. Volver a correrlo borra **sólo** la bodega que sembró
 * ese perfil (lleva `seedProfile`) y la vuelve a crear; si encuentra una bodega con ese id que no
 * sembró, aborta.
 *
 * Requiere `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, credenciales de Admin (las de `.env.local`) o los
 * emuladores (`FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`), y `SEED_PASSWORD` (la
 * contraseña de todas las cuentas sembradas, mínimo 8 caracteres).
 *
 * `npm run seed:borrar -- <perfil>` borra la bodega de ese perfil por completo y no la vuelve a
 * crear: Firestore, sus archivos en Storage y las cuentas sembradas en Auth (Ajustes 9). Las mismas
 * guardas: sólo lo que lleva la marca de ese perfil, y contra un proyecto real pide `--yes`.
 *
 * Un perfil no reconocido aborta en vez de caer a un default: un dedazo no debe sembrar la
 * cuenta equivocada. Contra un proyecto real (sin emuladores) pide `--yes`: sin él dice a dónde
 * escribiría y qué bodega rehace, y no escribe nada.
 */
import {
  getAdminAuth,
  getAdminFirestore,
  getAdminStorageBucket,
} from "@/shared/api/firebase-admin";
import { LEGAL_TERMS_VERSION } from "@/shared/lib/legal-content";
import { removeSeedWorkspace, resetSeedWorkspace, type SeedWorkspace } from "./seed/accounts";
import { DEMO, E2E, seedDemo, seedE2e } from "./seed/profiles";
import { SHOWCASE, seedShowcase } from "./seed/showcase";

const PROFILES = ["demo", "e2e", "presentacion"] as const;

const WORKSPACE_OF: Record<(typeof PROFILES)[number], string> = {
  demo: "seed-demo",
  e2e: E2E.workspace.id,
  presentacion: SHOWCASE.id,
};

type Profile = (typeof PROFILES)[number];

const SEED_OF: Record<Profile, SeedWorkspace> = {
  demo: DEMO,
  e2e: E2E.workspace,
  presentacion: SHOWCASE,
};

function isProfile(value: string | undefined): value is Profile {
  return PROFILES.includes(value as Profile);
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main(): Promise<void> {
  const removing = process.argv[2] === "borrar";
  const requested = removing ? process.argv[3] : process.argv[2];
  if (!isProfile(requested)) {
    fail(
      requested
        ? `Perfil desconocido: "${requested}". Usa uno de: ${PROFILES.join(" | ")}.`
        : `Falta el perfil. Usa uno de: ${PROFILES.join(" | ")}.`,
    );
  }
  const password = process.env.SEED_PASSWORD ?? "";
  if (!removing && password.length < 8) {
    fail("Falta SEED_PASSWORD (mínimo 8 caracteres) en .env.local.");
  }

  const db = getAdminFirestore();
  const auth = getAdminAuth();
  if (!db || !auth) fail("Sin NEXT_PUBLIC_FIREBASE_PROJECT_ID no hay a dónde sembrar.");
  const target = process.env.FIRESTORE_EMULATOR_HOST
    ? `emulador ${process.env.FIRESTORE_EMULATOR_HOST}`
    : `proyecto ${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}`;
  if (removing) {
    await remove(requested, db, auth, target);
    return;
  }
  console.log(`seed:${requested} → ${target}`);
  if (!process.env.FIRESTORE_EMULATOR_HOST && !process.argv.includes("--yes")) {
    console.log(
      [
        `Se borraría y volvería a sembrar sólo la bodega "${WORKSPACE_OF[requested]}" (las bodegas reales no se tocan),`,
        "con cuentas @example.com y la contraseña de SEED_PASSWORD.",
        `Para hacerlo de verdad: npm run seed:${requested} -- --yes`,
      ].join("\n"),
    );
    process.exit(0);
  }

  const options = { db, auth, password, legalVersion: LEGAL_TERMS_VERSION };
  if (requested === "demo") {
    await resetSeedWorkspace(db, "seed-demo", "demo");
    await seedDemo(options);
    console.log("Listo: /seed-demo · dueña seed-demo@example.com (más centro, norte y ventas).");
  } else if (requested === "presentacion") {
    await resetSeedWorkspace(db, SHOWCASE.id, "presentacion");
    const { products } = await seedShowcase(options);
    const accounts = [SHOWCASE.owner, ...SHOWCASE.members];
    console.log(
      `Listo: /${SHOWCASE.id} · ${products} productos. Cuentas (contraseña: SEED_PASSWORD):`,
    );
    for (const account of accounts) console.log(`  ${account.email} · ${account.displayName}`);
  } else {
    await resetSeedWorkspace(db, E2E.workspace.id, "e2e");
    await seedE2e(options);
    console.log(`Listo: /${E2E.workspace.id} · ${E2E.workspace.owner.email} y su punto.`);
  }
}

async function remove(
  profile: Profile,
  db: NonNullable<ReturnType<typeof getAdminFirestore>>,
  auth: NonNullable<ReturnType<typeof getAdminAuth>>,
  target: string,
): Promise<void> {
  const seed = SEED_OF[profile];
  console.log(`seed:borrar ${profile} → ${target}`);
  if (!process.env.FIRESTORE_EMULATOR_HOST && !process.argv.includes("--yes")) {
    console.log(
      [
        `Se borraría por completo la bodega "${seed.id}" (sólo si la sembró el perfil ${profile}):`,
        "sus datos, sus archivos y estas cuentas sembradas:",
        ...[seed.owner, ...seed.members].map((account) => `  ${account.email}`),
        "Las bodegas reales y la gente real que hayas invitado no se borran.",
        `Para hacerlo de verdad: npm run seed:borrar -- ${profile} --yes`,
      ].join("\n"),
    );
    return;
  }
  // Sin bucket configurado se borra lo demás y se avisa: la siembra no sube archivos, pero una
  // demostración sí (logo, fotos de productos).
  const bucket = getAdminStorageBucket();
  const report = await removeSeedWorkspace(db, auth, bucket, seed, profile);
  console.log(
    [
      report.workspaceExisted
        ? `Listo: bodega "${seed.id}" borrada.`
        : `La bodega "${seed.id}" ya no existía; se limpió lo que quedaba.`,
      bucket
        ? `Archivos borrados: ${report.files}.`
        : "Sin bucket de Storage configurado: los archivos no se revisaron.",
      `Cuentas borradas: ${report.accounts.length ? report.accounts.join(", ") : "ninguna"}.`,
      report.detachedUsers > 0
        ? `A ${report.detachedUsers} persona(s) real(es) sólo se le quitó esta bodega de su lista.`
        : null,
      `Para volver a cargarla: npm run seed:${profile}${process.env.FIRESTORE_EMULATOR_HOST ? "" : " -- --yes"}`,
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));
