"use client";

import { AuthGuard } from "@/features/auth";
import { AppLayout } from "@/widgets/app-layout";
import { WorkspaceGate } from "@/widgets/workspace-gate";

export function PrivateShell({ slug, children }: { slug: string; children: React.ReactNode }) {
  return (
    <AuthGuard>
      <WorkspaceGate slug={slug}>
        <AppLayout>{children}</AppLayout>
      </WorkspaceGate>
    </AuthGuard>
  );
}
