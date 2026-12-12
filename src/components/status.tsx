import { CheckCircleIcon, ClockIcon, PrinterIcon, ProhibitIcon } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import type { Status } from "@/lib/store";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<Status, { badge: string; Icon: typeof ClockIcon }> = {
  // Orange = waiting at godown, blue = slip printed, green = dispatched.
  pending: { badge: "bg-primary-soft text-primary-strong", Icon: ClockIcon },
  printed: { badge: "bg-info-soft text-info-strong", Icon: PrinterIcon },
  dispatched: { badge: "bg-success-soft text-success-strong", Icon: CheckCircleIcon },
  cancelled: { badge: "bg-muted text-muted-foreground", Icon: ProhibitIcon },
};

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const { t } = useI18n();
  const { badge, Icon } = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs leading-5 font-semibold whitespace-nowrap",
        badge,
        className,
      )}
    >
      <Icon weight="fill" className="size-3.5" />
      {t(`st.${status}`)}
    </span>
  );
}

export function VehiclePlate({ children, className }: { children: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-block rounded border border-ink/70 bg-[#ffe15a] px-1.5 py-px font-mono text-[14px] font-bold tracking-wide text-ink",
        className,
      )}
    >
      {children}
    </span>
  );
}
