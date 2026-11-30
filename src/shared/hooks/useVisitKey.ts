"use client";

import { useEffect, useState } from "react";

/**
 * Una llave que cambia cada vez que se sale de la pantalla (Ajustes 9).
 *
 * Con `cacheComponents`, Next no desmonta la ruta que dejas: la guarda oculta en un `<Activity>` y
 * al volver la enseña tal cual, con su estado. Para una lista está bien; para un formulario de
 * "nuevo" no: quien guardaba y emitía una cotización y volvía a "Nueva cotización" la encontraba
 * llena con la anterior. Ocultar corre la limpieza de los efectos, así que ahí se cambia la llave;
 * puesta como `key` del formulario, al volver se monta de cero.
 */
export function useVisitKey(): number {
  const [visit, setVisit] = useState(0);
  useEffect(() => () => setVisit((value) => value + 1), []);
  return visit;
}
