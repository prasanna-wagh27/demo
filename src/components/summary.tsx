import { useI18n } from "@/lib/i18n";
import type { Summary } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Office orders: three counts on one quiet line. */
export function SummaryStrip({ summary }: { summary: Summary }) {
  const { t } = useI18n();
  const items = [
    { id: "kpi-approved", label: t("sum.approved"), value: summary.approved, tone: "text-foreground" },
    { id: "kpi-waiting", label: t("sum.pending"), value: summary.pending, tone: "text-primary-strong" },
    { id: "kpi-dispatched", label: t("sum.dispatched"), value: summary.dispatched, tone: "text-success-strong" },
  ];
  return (
    <section aria-label={t("sum.today")} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm text-muted-foreground">
      {items.map((x) => (
        <span key={x.id} data-testid={x.id}>
          <b className={cn("tnum mr-1.5 text-xl font-bold", x.tone)}>{x.value}</b>
          {x.label}
        </span>
      ))}
    </section>
  );
}
