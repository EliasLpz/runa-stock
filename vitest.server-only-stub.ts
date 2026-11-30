// Stub de "server-only" para Vitest: el paquete real usa el bundler de Next.js para distinguir
// compilaciones de servidor/cliente, algo que Vitest no hace. Sin este alias, cualquier módulo con
// `import "server-only"` lanza en pruebas aunque su lógica sea pura. No-op intencional.
export {};
