/**
 * Siembra de datos, único punto de entrada (patrón de Runa Forge, Fase 73).
 *
 * Fase 0: **stub**. Los perfiles reales (`demo`: bodega ficticia con puntos, catálogo y compras;
 * `e2e`: las cuentas de los specs) se escriben en la Fase 16. El script ya existe para que
 * `npm run seed:demo` / `seed:e2e` tengan a dónde apuntar desde el primer día.
 *
 * Un perfil no reconocido aborta en vez de caer a un default: un dedazo no debe sembrar la
 * cuenta equivocada.
 */
const PROFILES = ["demo", "e2e"] as const;

type Profile = (typeof PROFILES)[number];

function isProfile(value: string | undefined): value is Profile {
  return PROFILES.includes(value as Profile);
}

function main(): void {
  const requested = process.argv[2];
  if (!isProfile(requested)) {
    console.error(
      requested
        ? `Perfil desconocido: "${requested}". Usa uno de: ${PROFILES.join(" | ")}.`
        : `Falta el perfil. Usa uno de: ${PROFILES.join(" | ")}.`,
    );
    process.exit(1);
  }

  console.log(`seed:${requested} todavía no siembra nada: se escribe en la Fase 16.`);
}

main();
