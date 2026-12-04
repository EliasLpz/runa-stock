/**
 * Doble en memoria del Admin SDK, para las pruebas de autorización de las rutas de servidor
 * (`tests/server-routes/`).
 *
 * Por qué existe, y por qué no se usa el emulador: `tests/firestore-rules` y `tests/storage-rules`
 * prueban la capa de REGLAS, y ahí el emulador es imprescindible porque lo que se prueba es el
 * motor de reglas. Aquí se prueba justo lo contrario: el código que corre **con el Admin SDK, que
 * ignora las reglas por diseño**. Un emulador no añadiría nada — el Admin SDK escribiría igual — y
 * sí añadiría una dependencia de JDK a `npm run test`, que es la suite que corre en cada fase. Lo
 * que hace falta es poder afirmar *a qué documento tocó la ruta*, y para eso un doble que registra
 * rutas leídas y escritas es más preciso que una base real.
 *
 * Cubre sólo la superficie de Firestore que estas rutas usan: `collection`/`doc` anidados,
 * `where(...).get()` con `==` y `!=`, `batch()` y los centinelas de `FieldValue`. No pretende ser
 * una reimplementación de Firestore; si una ruta empieza a usar algo que no está aquí, la prueba
 * falla con un error explícito en vez de dar un falso verde.
 */

export type FakeDocData = Record<string, unknown>;

type FakeFilter = { field: string; op: string; value: unknown };

type FakeWriteOp =
  { kind: "set" | "update"; path: string; data: FakeDocData } | { kind: "delete"; path: string };

/** Como el Admin SDK: un `update` sin campos falla (la siembra de la Fase 18 lo encontró). */
function assertNotEmpty(data: FakeDocData): void {
  if (Object.keys(data).length === 0) {
    throw new Error("FakeAdminFirestore: update() sin campos (Firestore lo rechaza)");
  }
}

function pathOf(segments: string[]): string {
  return segments.join("/");
}

function readField(data: FakeDocData, field: string): unknown {
  return field
    .split(".")
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === "object" ? (value as FakeDocData)[key] : undefined,
      data,
    );
}

function matches(data: FakeDocData, filter: FakeFilter): boolean {
  const value = readField(data, filter.field);
  if (filter.op === "==") return value === filter.value;
  if (filter.op === "!=") return value !== filter.value;
  if (filter.op === "array-contains") return Array.isArray(value) && value.includes(filter.value);
  if (filter.op === "<" || filter.op === "<=" || filter.op === ">" || filter.op === ">=") {
    if (typeof value !== "number" || typeof filter.value !== "number") return false;
    if (filter.op === "<") return value < filter.value;
    if (filter.op === "<=") return value <= filter.value;
    if (filter.op === ">") return value > filter.value;
    return value >= filter.value;
  }
  throw new Error(`FakeAdminFirestore: operador ${filter.op} no soportado en where()`);
}

class FakeDocSnapshot {
  constructor(
    readonly id: string,
    private readonly value: FakeDocData | undefined,
    /** Las rutas recorren `snapshot.docs` y escriben por `doc.ref` (p. ej. propagar el estado de
     * una bodega a sus miembros), así que el snapshot lleva su referencia. */
    readonly ref: FakeDocRef,
  ) {}

  get exists(): boolean {
    return this.value !== undefined;
  }

  data(): FakeDocData | undefined {
    return this.value;
  }
}

type FakeQuerySnapshot = { docs: FakeDocSnapshot[]; size: number; empty: boolean };

export class FakeAdminFirestore {
  /** `path -> datos`, con `path` en el formato de Firestore (`workspaces/A/members/B`). */
  private readonly documents = new Map<string, FakeDocData>();

  /**
   * Toda lectura de documento o consulta, en orden. Es la evidencia central de estas pruebas:
   * una ruta que deriva la bodega del token nunca debe aparecer aquí leyendo una bodega ajena.
   */
  readonly readPaths: string[] = [];

  /** Toda escritura efectiva (tras `commit()`), en orden. */
  readonly writtenPaths: string[] = [];

  seed(path: string, data: FakeDocData): void {
    this.documents.set(path, data);
  }

  raw(path: string): FakeDocData | undefined {
    return this.documents.get(path);
  }

  /** Documentos directos de una colección (`workspaces/w/stock`), para revisar el estado. */
  list(collectionPath: string): Array<{ id: string; data: FakeDocData }> {
    const depth = collectionPath.split("/").length + 1;
    return [...this.documents]
      .filter(([path]) => path.startsWith(`${collectionPath}/`) && path.split("/").length === depth)
      .map(([path, data]) => ({ id: path.split("/").at(-1) ?? path, data }));
  }

  /** Rutas leídas o escritas que cuelgan de una bodega concreta. */
  touchedUnder(workspaceId: string): string[] {
    return [...this.readPaths, ...this.writtenPaths].filter((path) =>
      path.startsWith(`workspaces/${workspaceId}`),
    );
  }

  collection(name: string): FakeCollectionRef {
    return new FakeCollectionRef(this, [name]);
  }

  /** Consulta de grupo de colección: cualquier subcolección con ese nombre, cuelgue de donde
   * cuelgue. */
  collectionGroup(name: string): FakeQuery {
    return new FakeQuery(this, [name], [], "group");
  }

  batch(): FakeWriteBatch {
    return new FakeWriteBatch(this);
  }

  /** Como `recursiveDelete` del Admin SDK: el documento y todo lo que cuelga de él. */
  async recursiveDelete(ref: FakeDocRef): Promise<void> {
    for (const path of [...this.documents.keys()]) {
      if (path === ref.path || path.startsWith(`${ref.path}/`)) {
        this.applyWrite({ kind: "delete", path });
      }
    }
  }

  /**
   * Transacción. Lee en vivo y **acumula las escrituras hasta que el callback resuelve**, igual
   * que el Admin SDK: eso hace observable que un rechazo a media transacción no deje ni una
   * escritura suelta.
   *
   * Lo que NO simula es el reintento por contención: aquí no hay escritores concurrentes. La
   * atomicidad real se la damos a Firestore; este doble sólo comprueba qué documentos toca la
   * ruta y en qué orden decide.
   */
  async runTransaction<T>(
    updateFunction: (transaction: FakeTransaction) => Promise<T>,
  ): Promise<T> {
    const transaction = new FakeTransaction(this);
    const result = await updateFunction(transaction);
    transaction.commit();
    return result;
  }

  private idCounter = 0;

  /** @internal */
  nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  /** @internal */
  readDoc(path: string): FakeDocData | undefined {
    this.readPaths.push(path);
    return this.documents.get(path);
  }

  /** @internal */
  readQuery(
    prefix: string,
    filters: FakeFilter[],
    scope: "collection" | "group" = "collection",
  ): Array<{ id: string; path: string; data: FakeDocData }> {
    const description = filters.map((f) => `${f.field}${f.op}${String(f.value)}`).join("&");
    this.readPaths.push(description ? `${prefix}?${description}` : prefix);

    const results: Array<{ id: string; path: string; data: FakeDocData }> = [];
    for (const [path, data] of this.documents) {
      const segments = path.split("/");
      if (scope === "group") {
        // El grupo empareja por el nombre de la colección PADRE del documento, cuelgue de donde
        // cuelgue: `workspaces/x/orders/y` entra en el grupo `orders`.
        if (segments.length < 2 || segments[segments.length - 2] !== prefix) continue;
      } else {
        if (!path.startsWith(`${prefix}/`)) continue;
        if (path.slice(prefix.length + 1).includes("/")) continue; // no desciende
      }
      if (filters.every((filter) => matches(data, filter))) {
        results.push({ id: segments[segments.length - 1], path, data });
      }
    }
    return results;
  }

  /** @internal */
  applyWrite(op: FakeWriteOp): void {
    this.writtenPaths.push(op.path);
    if (op.kind === "delete") {
      this.documents.delete(op.path);
      return;
    }
    // Los centinelas de `FieldValue` se guardan tal cual, salvo `increment` (saldos de la
    // Fase 9), que se suma al valor actual para poder afirmar sobre el resultado.
    const current = this.documents.get(op.path) ?? {};
    const data: Record<string, unknown> = { ...op.data };
    for (const [field, value] of Object.entries(data)) {
      const sentinel = value as { constructor?: { name?: string }; operand?: unknown } | null;
      if (sentinel?.constructor?.name === "NumericIncrementTransform") {
        const base = typeof current[field] === "number" ? (current[field] as number) : 0;
        data[field] = base + Number(sentinel.operand);
      }
    }
    this.documents.set(op.path, { ...current, ...data });
  }
}

class FakeCollectionRef {
  constructor(
    private readonly db: FakeAdminFirestore,
    private readonly segments: string[],
  ) {}

  /** El documento del que cuelga esta subcolección, o `null` si es una colección raíz
   * (`doc.ref.parent.parent.id`). */
  get parent(): FakeDocRef | null {
    return this.segments.length > 1 ? new FakeDocRef(this.db, this.segments.slice(0, -1)) : null;
  }

  /** Sin id, uno secuencial (como `add`): `collection.doc()` para crear dentro de una transacción. */
  doc(id?: string): FakeDocRef {
    return new FakeDocRef(this.db, [...this.segments, id ?? `generado-${this.db.nextId()}`]);
  }

  /** Id secuencial y determinista: una prueba que afirme sobre el documento creado no debería
   * depender de un UUID distinto en cada corrida. */
  async add(data: FakeDocData): Promise<FakeDocRef> {
    const ref = new FakeDocRef(this.db, [...this.segments, `generado-${this.db.nextId()}`]);
    this.db.applyWrite({ kind: "set", path: ref.path, data });
    return ref;
  }

  where(field: string, op: string, value: unknown): FakeQuery {
    return new FakeQuery(this.db, this.segments, [{ field, op, value }]);
  }

  orderBy(field: string, direction: "asc" | "desc" = "asc"): FakeQuery {
    return new FakeQuery(this.db, this.segments, []).orderBy(field, direction);
  }

  count() {
    return new FakeQuery(this.db, this.segments, []).count();
  }

  get(): Promise<FakeQuerySnapshot> {
    return new FakeQuery(this.db, this.segments, []).get();
  }
}

class FakeQuery {
  constructor(
    private readonly db: FakeAdminFirestore,
    private readonly segments: string[],
    private readonly filters: FakeFilter[],
    private readonly scope: "collection" | "group" = "collection",
    private readonly order: { field: string; direction: "asc" | "desc" } | null = null,
  ) {}

  where(field: string, op: string, value: unknown): FakeQuery {
    return new FakeQuery(
      this.db,
      this.segments,
      [...this.filters, { field, op, value }],
      this.scope,
      this.order,
    );
  }

  /** Ordena por un campo numérico o de texto (los que no lo tienen quedan fuera, como Firestore). */
  orderBy(field: string, direction: "asc" | "desc" = "asc"): FakeQuery {
    return new FakeQuery(this.db, this.segments, this.filters, this.scope, { field, direction });
  }

  limit(): FakeQuery {
    return this;
  }

  /** Agregado `count()`: sólo el total. */
  count() {
    return {
      get: async () => {
        const { size } = await this.get();
        return { data: () => ({ count: size }) };
      },
    };
  }

  async get(): Promise<FakeQuerySnapshot> {
    let rows = this.db.readQuery(pathOf(this.segments), this.filters, this.scope);
    if (this.order) {
      const { field, direction } = this.order;
      rows = rows
        .filter((row) => row.data[field] !== undefined)
        .sort((a, b) => {
          const left = a.data[field] as number | string;
          const right = b.data[field] as number | string;
          const compared = left < right ? -1 : left > right ? 1 : 0;
          return direction === "desc" ? -compared : compared;
        });
    }
    const docs = rows.map(
      (row) => new FakeDocSnapshot(row.id, row.data, new FakeDocRef(this.db, row.path.split("/"))),
    );
    return { docs, size: docs.length, empty: docs.length === 0 };
  }
}

export class FakeDocRef {
  constructor(
    private readonly db: FakeAdminFirestore,
    readonly segments: string[],
  ) {}

  get path(): string {
    return pathOf(this.segments);
  }

  get id(): string {
    return this.segments[this.segments.length - 1];
  }

  get parent(): FakeCollectionRef {
    return new FakeCollectionRef(this.db, this.segments.slice(0, -1));
  }

  collection(name: string): FakeCollectionRef {
    return new FakeCollectionRef(this.db, [...this.segments, name]);
  }

  async get(): Promise<FakeDocSnapshot> {
    return new FakeDocSnapshot(this.id, this.db.readDoc(this.path), this);
  }

  /** Siempre fusiona. Las rutas que llegan aquí usan `{ merge: true }` sin excepción; un `set`
   * destructivo sería un cambio de comportamiento que esta prueba debería notar, no absorber. */
  async set(data: FakeDocData, options?: { merge?: boolean }): Promise<void> {
    if (!options?.merge) this.db.applyWrite({ kind: "delete", path: this.path });
    this.db.applyWrite({ kind: "set", path: this.path, data });
  }

  /** Como `create` del Admin SDK: falla si el documento ya existe. */
  async create(data: FakeDocData): Promise<void> {
    if (this.db.raw(this.path) !== undefined) throw new Error("ALREADY_EXISTS");
    this.db.applyWrite({ kind: "set", path: this.path, data });
  }

  async delete(): Promise<void> {
    this.db.applyWrite({ kind: "delete", path: this.path });
  }

  async update(data: FakeDocData): Promise<void> {
    assertNotEmpty(data);
    this.db.applyWrite({ kind: "update", path: this.path, data });
  }
}

export class FakeTransaction {
  private readonly ops: FakeWriteOp[] = [];

  constructor(private readonly db: FakeAdminFirestore) {}

  async get(ref: FakeDocRef): Promise<FakeDocSnapshot>;
  async get(ref: FakeQuery | FakeCollectionRef): Promise<FakeQuerySnapshot>;
  async get(
    ref: FakeDocRef | FakeQuery | FakeCollectionRef,
  ): Promise<FakeDocSnapshot | FakeQuerySnapshot> {
    // Como el SDK real, una transacción también lee consultas (siempre antes de escribir).
    if (!(ref instanceof FakeDocRef)) return ref.get();
    return new FakeDocSnapshot(ref.id, this.db.readDoc(ref.path), ref);
  }

  set(ref: FakeDocRef, data: FakeDocData, options?: { merge?: boolean }): void {
    // Un `set` sin merge reemplaza el documento: se registra como borrado + escritura.
    if (!options?.merge) this.ops.push({ kind: "delete", path: ref.path });
    this.ops.push({ kind: "set", path: ref.path, data });
  }

  update(ref: FakeDocRef, data: FakeDocData): void {
    assertNotEmpty(data);
    this.ops.push({ kind: "update", path: ref.path, data });
  }

  delete(ref: FakeDocRef): void {
    this.ops.push({ kind: "delete", path: ref.path });
  }

  /** @internal */
  commit(): void {
    for (const op of this.ops) this.db.applyWrite(op);
  }
}

class FakeWriteBatch {
  private readonly ops: FakeWriteOp[] = [];

  constructor(private readonly db: FakeAdminFirestore) {}

  set(ref: FakeDocRef, data: FakeDocData, options?: { merge?: boolean }): void {
    // Un `set` sin merge reemplaza el documento: se registra como borrado + escritura.
    if (!options?.merge) this.ops.push({ kind: "delete", path: ref.path });
    this.ops.push({ kind: "set", path: ref.path, data });
  }

  update(ref: FakeDocRef, data: FakeDocData): void {
    assertNotEmpty(data);
    this.ops.push({ kind: "update", path: ref.path, data });
  }

  delete(ref: FakeDocRef): void {
    this.ops.push({ kind: "delete", path: ref.path });
  }

  async commit(): Promise<void> {
    for (const op of this.ops) this.db.applyWrite(op);
  }
}

/** Claims extra que el doble devuelve para un token (= uid). */
export type FakeTokenClaims = { email?: string; email_verified?: boolean };

/**
 * Doble de `getAdminAuth()`. El ID token de estas pruebas **es** el uid: así el código real de
 * `verifyRequestUser` (parseo del header `Bearer`, rechazo si falta) se ejercita de verdad en vez
 * de sustituirse por un mock. `claims` permite simular el correo del token (super admin de
 * bootstrap).
 */
export function createFakeAdminAuth(claims: Record<string, FakeTokenClaims> = {}) {
  return {
    verifyIdToken: async (token: string) => {
      if (!token || token === "token-invalido") throw new Error("token inválido");
      return { uid: token, ...claims[token] };
    },
  };
}

/** Petición con los mismos headers que envía un llamador real: `Authorization: Bearer <uid>`. */
export function authedRequest(
  url: string,
  init: { method?: string; uid?: string; body?: unknown } = {},
): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (init.uid) headers.authorization = `Bearer ${init.uid}`;
  return new Request(url, {
    method: init.method ?? "POST",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}
