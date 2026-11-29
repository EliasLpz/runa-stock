import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
  type CollectionReference,
  type DocumentReference,
  type QueryConstraint,
  type UpdateData,
} from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { queryClient } from "@/shared/api/query-client";

export type WithId<T> = T & { id: string };

/**
 * Fábrica de API CRUD para subcolecciones aisladas bajo `workspaces/{workspaceId}/...` (modelo
 * multi-tenant de ARCHITECTURE.md). Copiada de Runa Forge **sin `countField`**: Runa Stock no
 * tiene planes ni topes por recurso (§3.2 del plan), así que no hay contador que mantener en el
 * mismo batch y cada alta/baja es una sola escritura.
 *
 * Sólo para datos que el cliente puede escribir según `firestore.rules`. Lo que mueve stock o
 * dinero va por las rutas transaccionales `/api/*` (§4.9), nunca por aquí.
 */
export function createWorkspaceSubcollectionApi<T extends Record<string, unknown>>(
  subcollection: string,
) {
  function getCollectionRef(workspaceId: string): CollectionReference<T> {
    return collection(
      firestore,
      "workspaces",
      workspaceId,
      subcollection,
    ) as CollectionReference<T>;
  }

  function getDocRef(workspaceId: string, id: string): DocumentReference<T, T> {
    return doc(getCollectionRef(workspaceId), id) as DocumentReference<T, T>;
  }

  /** Invalida el caché de React Query de esta subcolección tras cada escritura, para que las
   * tablas que leen con `getAll` reflejen el cambio sin abrir un listener en tiempo real. */
  function invalidate(workspaceId: string): void {
    void queryClient.invalidateQueries({ queryKey: [subcollection, workspaceId] });
  }

  /** Lectura única, cacheada por React Query. Es la vía por defecto: `subscribe` sólo donde el
   * tiempo real se justifica (costo de lecturas). */
  async function getAll(
    workspaceId: string,
    ...constraints: QueryConstraint[]
  ): Promise<WithId<T>[]> {
    const collectionQuery = query(getCollectionRef(workspaceId), ...constraints);
    const snapshot = await getDocs(collectionQuery);
    return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as T) }));
  }

  function subscribe(
    workspaceId: string,
    onChange: (items: WithId<T>[]) => void,
    onError: (error: Error) => void,
    ...constraints: QueryConstraint[]
  ): () => void {
    const collectionQuery = query(getCollectionRef(workspaceId), ...constraints);
    return onSnapshot(
      collectionQuery,
      (snapshot) => {
        onChange(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as T) })));
      },
      onError,
    );
  }

  /** Suscripción en tiempo real a un solo documento, para pantallas que sólo conocen un `id`
   * puntual y no deben poder listar la subcolección completa. */
  function subscribeDoc(
    workspaceId: string,
    id: string,
    onChange: (item: WithId<T> | null) => void,
    onError: (error: Error) => void,
  ): () => void {
    return onSnapshot(
      getDocRef(workspaceId, id),
      (docSnap) => {
        onChange(docSnap.exists() ? { id: docSnap.id, ...(docSnap.data() as T) } : null);
      },
      onError,
    );
  }

  /**
   * `createdAt` se estampa aquí y no en cada entidad. Va ANTES del spread de `data` para que una
   * entidad que fija su propio `createdAt` conserve su valor explícito.
   */
  async function create(workspaceId: string, data: T): Promise<string> {
    const payload = { createdAt: Date.now(), ...data } as T;
    const ref = await addDoc(getCollectionRef(workspaceId), payload);
    invalidate(workspaceId);
    return ref.id;
  }

  async function update(workspaceId: string, id: string, data: Partial<T>): Promise<void> {
    await updateDoc(getDocRef(workspaceId, id), data as UpdateData<T>);
    invalidate(workspaceId);
  }

  async function remove(workspaceId: string, id: string): Promise<void> {
    await deleteDoc(getDocRef(workspaceId, id));
    invalidate(workspaceId);
  }

  /** Archivar en vez de borrar (convención del proyecto): `archivedAt` con la hora, o `null` para
   * reactivar. */
  async function setArchived(
    workspaceId: string,
    id: string,
    archivedAt: number | null,
  ): Promise<void> {
    await updateDoc(getDocRef(workspaceId, id), { archivedAt } as UpdateData<T>);
    invalidate(workspaceId);
  }

  return {
    subcollection,
    getCollectionRef,
    getAll,
    subscribe,
    subscribeDoc,
    create,
    update,
    remove,
    archive: (workspaceId: string, id: string, now: number = Date.now()) =>
      setArchived(workspaceId, id, now),
    unarchive: (workspaceId: string, id: string) => setArchived(workspaceId, id, null),
  };
}
