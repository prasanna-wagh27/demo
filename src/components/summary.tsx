import { CheckCircleIcon, ClipboardTextIcon, ClockIcon } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import type { Summary } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Daily gate-out totals: Approved / Pending at Godown / Dispatched. */
export function SummaryStrip({ summary }: { summary: Summary }) {
  const { t } = useI18n();
  const cells = [
    { label: t("sum.approved"), value: summary.approved, Icon: ClipboardTextIcon, tone: "text-foreground", chip: "bg-muted text-body" },
    { label: t("sum.pending"), value: summary.pending, Icon: ClockIcon, tone: "text-primary-strong", chip: "bg-primary-soft text-primary" },
    { label: t("sum.dispatched"), value: summary.dispatched, Icon: CheckCircleIcon, tone: "text-success-strong", chip: "bg-success-soft text-success" },
  ];
  return (
    <section aria-label={t("sum.today")} className="grid grid-cols-3 gap-2 md:gap-4">
      {cells.map(({ label, value, Icon, tone, chip }) => (
        <div
          key={label}
          className="flex min-w-0 flex-col justify-between gap-1 rounded-2xl border border-border bg-card p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] md:p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[13px] leading-tight font-semibold text-body md:text-[15px]">{label}</span>
            <span className={cn("hidden size-9 shrink-0 place-items-center rounded-xl md:grid", chip)}>
              <Icon weight="duotone" className="size-5" />
            </span>
          </div>
          <span className={cn("tnum text-3xl leading-none font-extrabold tracking-[-0.02em] md:text-4xl", tone)}>
            {value}
          </span>
        </div>
      ))}
    </section>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { id: T; label: string; count?: number }[];
}) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-border">
      {items.map((it) => {
        const active = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.id)}
            className={cn(
              "-mb-px flex h-12 items-center gap-2 border-b-[3px] px-4 text-base font-bold transition-colors",
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {it.label}
            {it.count !== undefined && (
              <span className={cn("tnum rounded-full px-2 text-xs leading-5", active ? "bg-primary-soft text-primary-strong" : "bg-muted")}>
                {it.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
