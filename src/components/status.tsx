import { CheckCircleIcon, ClockIcon, PrinterIcon, ProhibitIcon } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import type { Status } from "@/lib/store";
import { cn } from "@/lib/utils";

export const STATUS_STYLE: Record<Status, { badge: string; bar: string; Icon: typeof ClockIcon }> = {
  // Orange = waiting at godown, blue = slip printed, green = dispatched (high contrast for sunlight).
  pending: { badge: "bg-primary-soft text-primary-strong ring-primary/40", bar: "bg-primary", Icon: ClockIcon },
  printed: { badge: "bg-info-soft text-info-strong ring-info/40", bar: "bg-info", Icon: PrinterIcon },
  dispatched: {
    badge: "bg-success-soft text-success-strong ring-success/40",
    bar: "bg-success",
    Icon: CheckCircleIcon,
  },
  cancelled: { badge: "bg-muted text-muted-foreground ring-input", bar: "bg-input", Icon: ProhibitIcon },
};

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const { t } = useI18n();
  const { badge, Icon } = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        "inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] leading-tight font-bold whitespace-nowrap ring-1 ring-inset",
        badge,
        className,
      )}
    >
      <Icon weight="fill" className="size-4" />
      {t(`st.${status}`)}
    </span>
  );
}

export function VehiclePlate({ children, className }: { children: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-block rounded-md border-2 border-ink bg-[#ffe15a] px-2 py-0.5 font-mono text-[15px] font-bold tracking-wide text-ink",
        className,
      )}
    >
      {children}
    </span>
  );
}
