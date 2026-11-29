import "@testing-library/jest-dom/vitest";

// `src/shared/api/firebase/config.ts` inicializa Firebase a nivel de módulo. Sin credenciales
// dummy, cualquier prueba que importe (aunque sea de rebote) un barril que lo re-exporte falla con
// `auth/invalid-api-key`, aunque su lógica sea pura y nunca llame a Firebase.
process.env.NEXT_PUBLIC_FIREBASE_API_KEY ??= "test-api-key";
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ??= "test.firebaseapp.com";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ??= "test-project";
process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ??= "test-project.appspot.com";
process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ??= "000000000000";
process.env.NEXT_PUBLIC_FIREBASE_APP_ID ??= "1:000000000000:web:0000000000000000000000";
