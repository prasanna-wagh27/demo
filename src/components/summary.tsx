import { CheckCircleIcon, ClipboardTextIcon, ClockIcon } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import type { Summary } from "@/lib/store";
import { cn } from "@/lib/utils";

/** One compact KPI tile: small label, big number. */
export function Stat({
  label,
  value,
  Icon,
  tone,
  chip,
  testId,
}: {
  label: string;
  value: number;
  Icon: typeof ClockIcon;
  tone: string;
  chip: string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] md:px-4 md:py-3"
    >
      <div className="min-w-0">
        <p className="line-clamp-2 text-[12.5px] leading-tight font-semibold text-muted-foreground md:text-sm">{label}</p>
        <p className={cn("tnum mt-0.5 text-[26px] leading-none font-extrabold tracking-[-0.02em] md:text-3xl", tone)}>{value}</p>
      </div>
      <span className={cn("hidden size-9 shrink-0 place-items-center rounded-lg sm:grid", chip)}>
        <Icon weight="duotone" className="size-5" />
      </span>
    </div>
  );
}

export const STAT_TONES = {
  neutral: { tone: "text-foreground", chip: "bg-muted text-body" },
  waiting: { tone: "text-primary-strong", chip: "bg-primary-soft text-primary" },
  done: { tone: "text-success-strong", chip: "bg-success-soft text-success" },
} as const;

/** Office KPIs: Approved / Pending / Dispatched. */
export function SummaryStrip({ summary }: { summary: Summary }) {
  const { t } = useI18n();
  return (
    <section aria-label={t("sum.today")} className="grid grid-cols-3 gap-2 md:gap-3">
      <Stat label={t("sum.approved")} value={summary.approved} Icon={ClipboardTextIcon} {...STAT_TONES.neutral} testId="kpi-approved" />
      <Stat label={t("sum.pending")} value={summary.pending} Icon={ClockIcon} {...STAT_TONES.waiting} testId="kpi-waiting" />
      <Stat label={t("sum.dispatched")} value={summary.dispatched} Icon={CheckCircleIcon} {...STAT_TONES.done} testId="kpi-dispatched" />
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
    <div role="tablist" className="flex max-w-full gap-0.5 overflow-x-auto border-b border-border [scrollbar-width:none] md:gap-1 [&::-webkit-scrollbar]:hidden">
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
              "-mb-px flex h-12 shrink-0 items-center gap-1.5 border-b-[3px] px-3 text-[15px] font-bold whitespace-nowrap transition-colors md:gap-2 md:px-4 md:text-base",
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {it.label}
            {it.count !== undefined && (
              <span className={cn("tnum hidden rounded-full px-2 text-xs leading-5 sm:inline", active ? "bg-primary-soft text-primary-strong" : "bg-muted")}>
                {it.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
