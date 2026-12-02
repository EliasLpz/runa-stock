import type { LucideIcon } from "lucide-react";
import { cn } from "@/shared/lib/utils";

type StatusScreenProps = {
  icon: LucideIcon;
  title: string;
  description: React.ReactNode;
  tone?: "default" | "warning" | "destructive";
  children?: React.ReactNode;
};

/** Pantalla completa de estado (bodega en revisión, suspendida, sin acceso…). */
export function StatusScreen({
  icon: Icon,
  title,
  description,
  tone = "default",
  children,
}: StatusScreenProps) {
  return (
    <main className="flex min-h-svh flex-1 flex-col items-center justify-center bg-background px-4 pt-[calc(4rem+env(safe-area-inset-top))] pb-[calc(4rem+env(safe-area-inset-bottom))]">
      <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border border-border bg-card p-8 text-center">
        <span
          aria-hidden
          className={cn(
            "grid size-12 place-items-center rounded-full bg-muted",
            tone === "warning" && "bg-primary/10 text-primary-text",
            tone === "destructive" && "bg-destructive/10 text-destructive",
          )}
        >
          <Icon className="size-6" />
        </span>
        <div className="flex flex-col gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
          <div className="text-sm text-balance text-muted-foreground">{description}</div>
        </div>
        {children && <div className="flex w-full flex-col gap-2">{children}</div>}
      </div>
    </main>
  );
}
