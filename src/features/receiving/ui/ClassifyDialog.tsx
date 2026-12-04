"use client";

import { Camera, Loader2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  CONDITION_HINTS,
  CONDITION_LABELS,
  DEFAULT_RECEIVE_CONDITION,
  RECEIVE_CONDITIONS,
  type ReceiveCondition,
  type ReceiveDefault,
} from "@/entities/inventory";
import { productDisplayName, type Product } from "@/entities/product";
import { CameraScanner } from "@/features/scanner";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/responsive-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { classifyPending } from "../api/count";

type UnitRow = { key: number; serial: string; condition: ReceiveCondition };

const NO_QTYS: Record<ReceiveCondition, string> = {
  new: "",
  good: "",
  detail: "",
  repairable: "",
  scrap: "",
  parts: "",
};

function digits(value: string): number {
  const parsed = Number.parseInt(value.replace(/\D/g, ""), 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Clasifica lo contado de un producto (Ajustes 4). Por cantidad se reparte entre condiciones; por
 * unidad, cada pieza lleva su serie (la pistola escribe y Enter pasa a la siguiente). Se puede
 * clasificar una parte y dejar el resto por revisar.
 */
export function ClassifyDialog({
  workspaceId,
  orderId,
  lineId,
  product,
  pending,
  house = DEFAULT_RECEIVE_CONDITION,
  open,
  onOpenChange,
}: {
  workspaceId: string;
  orderId: string;
  lineId: string;
  product: Product;
  pending: number;
  /** Con qué entra lo recibido en la bodega (Fase 26, D-26.3): la condición que se propone. */
  house?: ReceiveDefault;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [qtys, setQtys] = useState<Record<ReceiveCondition, string>>(NO_QTYS);
  const [rows, setRows] = useState<UnitRow[]>([{ key: 0, serial: "", condition: house }]);
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const serialized = product.serialized;
  const assigned = serialized
    ? rows.filter((row) => row.serial.trim()).length
    : RECEIVE_CONDITIONS.reduce((sum, condition) => sum + digits(qtys[condition]), 0);
  const over = assigned > pending;

  function focusSerial(key: number) {
    window.setTimeout(() => document.getElementById(`classify-serial-${key}`)?.focus(), 0);
  }

  function addRow(after?: UnitRow) {
    if (rows.length >= pending) return;
    const key = Math.max(...rows.map((row) => row.key)) + 1;
    setRows((current) => [...current, { key, serial: "", condition: after?.condition ?? house }]);
    focusSerial(key);
  }

  /** La cámara llena la primera serie vacía; si no hay, agrega otra pieza con lo leído. */
  function handleCameraScan(code: string) {
    if (rows.some((row) => row.serial.trim() === code)) {
      toast.info(`La serie ${code} ya está en la lista`);
      return;
    }
    const empty = rows.find((row) => !row.serial.trim());
    if (empty) {
      setRows((current) =>
        current.map((row) => (row.key === empty.key ? { ...row, serial: code } : row)),
      );
      return;
    }
    if (rows.length >= pending) {
      toast.info(`Ya están las ${pending} piezas por revisar`);
      setCameraOpen(false);
      return;
    }
    const key = Math.max(...rows.map((row) => row.key)) + 1;
    const condition = rows.at(-1)?.condition ?? house;
    setRows((current) => [...current, { key, serial: code, condition }]);
  }

  async function submit() {
    if (assigned === 0 || over) return;
    setBusy(true);
    try {
      const result = await classifyPending({
        workspaceId,
        orderId,
        lineId,
        productId: product.id,
        groups: serialized
          ? []
          : RECEIVE_CONDITIONS.map((condition) => ({
              condition,
              qty: digits(qtys[condition]),
            })).filter((group) => group.qty > 0),
        units: serialized
          ? rows
              .filter((row) => row.serial.trim())
              .map((row) => ({ condition: row.condition, serial: row.serial.trim() }))
          : [],
      });
      result.warnings.forEach((warning) => toast.warning(warning));
      toast.success(
        `${result.classified} pieza(s) al inventario${
          pending - result.classified > 0
            ? `; quedan ${pending - result.classified} por revisar`
            : ""
        }`,
      );
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo clasificar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Clasificar {productDisplayName(product)}</DialogTitle>
          <DialogDescription>
            Hay <span className="font-mono">{pending}</span> por revisar. Lo que clasifiques entra
            al inventario y ya se puede vender; lo demás sigue por revisar.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-3">
          {serialized ? (
            <>
              <p className="text-xs text-muted-foreground">
                Se rastrea por unidad: escanea o escribe la serie de cada pieza y su estado.
              </p>
              <ul className="flex flex-col gap-2">
                {rows.map((row, index) => (
                  <li key={row.key} className="flex items-center gap-2">
                    <Input
                      id={`classify-serial-${row.key}`}
                      aria-label={`Serie de la pieza ${index + 1}`}
                      placeholder={`Serie ${index + 1}`}
                      className="font-mono"
                      autoFocus={index === 0}
                      value={row.serial}
                      onChange={(event) =>
                        setRows((current) =>
                          current.map((item) =>
                            item.key === row.key ? { ...item, serial: event.target.value } : item,
                          ),
                        )
                      }
                      onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.preventDefault();
                        const next = rows[index + 1];
                        if (next) focusSerial(next.key);
                        else if (row.serial.trim()) addRow(row);
                      }}
                    />
                    <Select
                      value={row.condition}
                      onValueChange={(next) =>
                        setRows((current) =>
                          current.map((item) =>
                            item.key === row.key
                              ? { ...item, condition: next as ReceiveCondition }
                              : item,
                          ),
                        )
                      }
                    >
                      <SelectTrigger className="w-36 shrink-0" aria-label="Estado">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RECEIVE_CONDITIONS.map((condition) => (
                          <SelectItem key={condition} value={condition}>
                            {CONDITION_LABELS[condition]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Quitar pieza"
                      disabled={rows.length === 1}
                      onClick={() =>
                        setRows((current) => current.filter((item) => item.key !== row.key))
                      }
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                {rows.length < pending && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    onClick={() => addRow(rows.at(-1))}
                  >
                    <Plus />
                    Otra pieza
                  </Button>
                )}
                <Button
                  type="button"
                  variant={cameraOpen ? "default" : "outline"}
                  size="sm"
                  className="w-fit"
                  onClick={() => setCameraOpen((current) => !current)}
                >
                  <Camera />
                  {cameraOpen ? "Cerrar cámara" : "Escanear series con la cámara"}
                </Button>
              </div>
              {cameraOpen && (
                <CameraScanner
                  onScan={handleCameraScan}
                  onClose={() => setCameraOpen(false)}
                  onDenied={(message) => {
                    toast.error(message, { duration: 10_000 });
                    setCameraOpen(false);
                  }}
                />
              )}
            </>
          ) : (
            <>
              <ul className="flex flex-col gap-2">
                {RECEIVE_CONDITIONS.map((condition) => (
                  <li
                    key={condition}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border p-2.5"
                  >
                    <label htmlFor={`classify-${condition}`} className="flex min-w-0 flex-col">
                      <span className="text-sm font-medium text-foreground">
                        {CONDITION_LABELS[condition]}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {CONDITION_HINTS[condition]}
                      </span>
                    </label>
                    <Input
                      id={`classify-${condition}`}
                      inputMode="numeric"
                      placeholder="0"
                      className="w-20 shrink-0 text-right font-mono"
                      value={qtys[condition]}
                      onChange={(event) =>
                        setQtys((current) => ({
                          ...current,
                          [condition]: event.target.value.replace(/\D/g, ""),
                        }))
                      }
                    />
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={() => setQtys({ ...NO_QTYS, [house]: String(pending) })}
              >
                Todo {CONDITION_LABELS[house].toLowerCase()}
              </Button>
            </>
          )}
          <p
            className={over ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
            aria-live="polite"
          >
            <span className="font-mono">{assigned}</span> de{" "}
            <span className="font-mono">{pending}</span>
            {over ? ": son más de las que contaste. Corrige el conteo primero." : " clasificadas"}
          </p>
        </DialogBody>
        <DialogFooter>
          <Button type="button" disabled={busy || assigned === 0 || over} onClick={submit}>
            {busy && <Loader2 className="animate-spin" />}
            Meter {assigned > 0 ? assigned : ""} al inventario
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
