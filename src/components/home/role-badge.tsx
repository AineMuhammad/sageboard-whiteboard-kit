import { Crown, Eye, PencilLine } from "lucide-react";
import type { ShareRole } from "@/server/db/schema";

const ROLES: Record<ShareRole, { label: string; icon: typeof Eye; className: string }> = {
  owner: { label: "Owner", icon: Crown, className: "bg-brand-soft text-brand-soft-ink" },
  edit: { label: "Can edit", icon: PencilLine, className: "bg-surface-muted text-ink-muted" },
  view: { label: "View only", icon: Eye, className: "bg-warning-soft text-warning-ink" },
};

export function RoleBadge({ role }: { role: ShareRole }) {
  const { label, icon: Icon, className } = ROLES[role];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>
      <Icon className="size-3" aria-hidden />
      {label}
    </span>
  );
}
