import { ArrowRightIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { type DayStat, salesStats } from "@/lib/books";
import { dailySalesCsv, downloadCsv } from "@/lib/csv";
import { fmtDate, fmtDay, locale } from "@/lib/format";
import { useBooks, useDemoState } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { fmtCompact, fmtMoney } from "@/lib/money";
import { PAY_MODES } from "@/lib/store";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

/** Two series, colour-blind safe (blue / orange): collected money and money still to collect. */
const COLLECTED = "bg-info-strong";
const DUE = "bg-primary";

type Range = 7 | 30;

function Kpi({ label, value, sub, testId, onClick }: { label: string; value: string; sub?: string | undefined; testId: string; onClick?: (() => void) | undefined }) {
  const body = (
    <>
      <p className="line-clamp-2 text-[12.5px] leading-tight font-semibold text-muted-foreground md:text-sm">{label}</p>
      <p data-testid={testId} className="mt-1 text-[24px] leading-none font-extrabold tracking-[-0.02em] md:text-[30px]">
        {value}
      </p>
      {sub && <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">{sub}</p>}
    </>
  );
  const cls = "min-w-0 rounded-xl border border-border bg-card px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] md:px-4 md:py-3.5";
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, "hover:bg-surface focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none")}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Round the top of the y-axis up to 1, 2, 2.5, 5 or 10 x 10^n paise so ticks read as clean numbers. */
function niceMax(v: number): number {
  if (v <= 0) return 100_00;
  const pow = 10 ** Math.floor(Math.log10(v));
  const f = v / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
}

function Swatch({ className }: { className: string }) {
  return <span aria-hidden className={cn("inline-block h-2.5 w-4 rounded-sm", className)} />;
}

/** Daily sales as columns: collected (blue) under still-due (orange). Hover, tap or focus a day to read it. */
function SalesChart({ days }: { days: DayStat[] }) {
  const { t, lang } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const [pin, setPin] = useState<number | null>(null);
  const top = niceMax(Math.max(...days.map((d) => d.sales)));
  const ticks = [top, top / 2, 0];
  const shown = days[hover ?? pin ?? days.length - 1] as DayStat;
  const step = days.length > 10 ? 5 : 1;
  const last = days.length - 1;
  const hasSales = days.some((d) => d.sales > 0);

  return (
    <div>
      {/* Readout: also the legend, so colour is never the only way to tell the two parts apart. */}
      <div aria-live="polite" data-testid="chart-readout" className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="text-[15px] font-bold">{fmtDay(shown.start, lang)}</p>
        <p className="tnum text-[15px]">
          <span className="text-muted-foreground">{t("dash.tipSales")} </span>
          <span className="font-extrabold">{fmtMoney(shown.sales)}</span>
          <span className="text-muted-foreground"> · {shown.orders === 1 ? t("dash.order1") : t("dash.orderN", { n: shown.orders })}</span>
        </p>
        <p className="tnum flex items-center gap-1.5 text-[15px]">
          <Swatch className={COLLECTED} />
          <span className="text-muted-foreground">{t("dash.collected")}</span>
          <span className="font-bold">{fmtMoney(shown.collected)}</span>
        </p>
        <p className="tnum flex items-center gap-1.5 text-[15px]">
          <Swatch className={DUE} />
          <span className="text-muted-foreground">{t("dash.due")}</span>
          <span className="font-bold">{fmtMoney(shown.due)}</span>
        </p>
      </div>

      <div className={cn("relative h-52 md:h-60", lang === "mr" ? "pl-[4.5rem]" : "pl-12")}>
        <div className="pointer-events-none absolute inset-y-0 right-0 left-0" aria-hidden>
          {ticks.map((v, i) => (
            <div key={v} className="absolute inset-x-0 flex items-center gap-2" style={{ top: `${(i / 2) * 100}%`, translate: i === 2 ? "0 -100%" : i === 1 ? "0 -50%" : "0 0" }}>
              <span className={cn("tnum text-right text-xs whitespace-nowrap text-muted-foreground", lang === "mr" ? "w-16" : "w-10")}>{fmtCompact(v, lang)}</span>
              <span className="h-px flex-1 bg-border" />
            </div>
          ))}
        </div>
        <div className="relative flex h-full items-end" role="group" aria-label={t("dash.chartTitle")}>
          {days.map((d, i) => {
            const pct = (n: number) => `${(n / top) * 100}%`;
            const on = (hover ?? pin) === i;
            return (
              <button
                key={d.start}
                type="button"
                data-testid={`bar-${i}`}
                aria-pressed={pin === i}
                aria-label={`${fmtDay(d.start, lang)}: ${t("dash.tipSales")} ${fmtMoney(d.sales)}, ${t("dash.collected")} ${fmtMoney(d.collected)}, ${t("dash.due")} ${fmtMoney(d.due)}`}
                onPointerEnter={(e) => e.pointerType === "mouse" && setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                onClick={() => setPin((p) => (p === i ? null : i))}
                className={cn("group flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none", on && "bg-muted/70")}
              >
                <span className="flex h-full w-full max-w-6 flex-col justify-end gap-[2px] group-focus-visible:outline-2 group-focus-visible:outline-ring">
                  {d.due > 0 && <span className={cn("block min-h-[2px] rounded-t-[4px]", DUE, d.collected === 0 || "rounded-b-none")} style={{ height: pct(d.due) }} />}
                  {d.collected > 0 && <span className={cn("block min-h-[2px]", COLLECTED, d.due === 0 && "rounded-t-[4px]")} style={{ height: pct(d.collected) }} />}
                </span>
              </button>
            );
          })}
        </div>
        {!hasSales && (
          <p className="absolute inset-0 grid place-items-center text-base font-bold text-muted-foreground">{t("dash.noSales")}</p>
        )}
      </div>
      <div className={cn("flex pt-2", lang === "mr" ? "pl-[4.5rem]" : "pl-12")} aria-hidden>
        {days.map((d, i) => (
          <div key={d.start} className="flex min-w-0 flex-1 justify-center">
            {(last - i) % step === 0 && (
              <span className={cn("tnum w-0 text-center text-xs whitespace-nowrap", i === last ? "font-bold text-foreground" : "text-muted-foreground")}>
                <span className="inline-block [translate:-50%_0]">
                  {step === 1 ? (
                    <>
                      {new Intl.DateTimeFormat(locale(lang), { weekday: "short" }).format(d.start)}
                      <span className="block">{new Date(d.start).getDate()}</span>
                    </>
                  ) : (
                    fmtDate(d.start, lang)
                  )}
                </span>
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A short list of labelled bars on one scale: label, amount, then a thin bar below. */
function BarList({ rows, tone, empty }: { rows: { id: string; label: string; value: number }[]; tone: string; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((n, r) => n + r.value, 0);
  if (total === 0) return <p className="px-5 pb-5 text-[15px] text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3.5 px-5 pb-5">
      {rows.map((r) => (
        <li key={r.id} data-testid={`bl-${r.id}`}>
          <div className="flex items-baseline justify-between gap-3 text-[15px]">
            <span className="min-w-0 truncate font-semibold">{r.label}</span>
            <span className="tnum shrink-0 font-bold">
              {fmtMoney(r.value)} <span className="text-[13px] font-medium text-muted-foreground">{Math.round((r.value / total) * 100)}%</span>
            </span>
          </div>
          <div className="mt-1.5 h-2 rounded-full bg-muted">
            <div className={cn("h-full rounded-full", tone)} style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Dashboard({ now, onOpenParty, onViewParties }: { now: number; onOpenParty: (key: string) => void; onViewParties: () => void }) {
  const { t, lang, material } = useI18n();
  const toast = useToast();
  const state = useDemoState();
  const books = useBooks();
  const [range, setRange] = useState<Range>(7);

  const stats = useMemo(() => salesStats(state, books, now, range), [state, books, now, range]);
  // Fixed headline numbers: today, the last 7 days and the 7 before them.
  const recent = useMemo(() => salesStats(state, books, now, 14).days, [state, books, now]);
  const today = recent[13] as DayStat;
  const sum = (days: DayStat[], f: (d: DayStat) => number) => days.reduce((n, d) => n + f(d), 0);
  const week = sum(recent.slice(7), (d) => d.sales);
  const before = sum(recent.slice(0, 7), (d) => d.sales);
  const delta = before > 0 ? Math.round(((week - before) / before) * 100) : null;
  const dues = books.parties.filter((b) => b.outstanding > 0).slice(0, 5);
  const orders = (n: number) => (n === 1 ? t("dash.order1") : t("dash.orderN", { n }));

  function exportCsv() {
    const d = new Date(now);
    const name = `daily-sales-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.csv`;
    downloadCsv(name, dailySalesCsv(stats.days));
    toast(t("dash.csv"));
  }

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <section className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
        <Kpi label={t("dash.todaySales")} value={fmtMoney(today.sales)} sub={orders(today.orders)} testId="kpi-today-sales" />
        <Kpi label={t("dash.collectedToday")} value={fmtMoney(today.received)} sub={t("dash.fromBills")} testId="kpi-today-cash" />
        <Kpi
          label={t("dash.week")}
          value={fmtMoney(week)}
          sub={delta === null ? undefined : delta === 0 ? t("dash.flat") : t(delta > 0 ? "dash.up" : "dash.down", { pct: Math.abs(delta) })}
          testId="kpi-week"
        />
        <Kpi
          label={t("dash.outstanding")}
          value={fmtMoney(books.outstanding)}
          sub={t("dash.fromParties", { n: books.partiesWithDues })}
          testId="kpi-outstanding"
          onClick={onViewParties}
        />
      </section>

      <div role="group" aria-label={t("dash.range")} className="flex items-center gap-1.5">
        {([7, 30] as const).map((r) => (
          <button
            key={r}
            type="button"
            data-testid={`range-${r}`}
            aria-pressed={range === r}
            onClick={() => setRange(r)}
            className={cn(
              "inline-flex h-9 items-center rounded-full border px-4 text-sm font-bold transition-colors",
              range === r ? "border-ink bg-ink text-white" : "border-input bg-card text-body hover:bg-surface",
            )}
          >
            {t(r === 7 ? "dash.range7" : "dash.range30")}
          </button>
        ))}
        <span className="tnum ml-auto text-sm text-muted-foreground">
          {t("dash.tipSales")} <span className="font-bold text-foreground">{fmtMoney(stats.sales)}</span> · {orders(stats.orders)}
        </span>
      </div>

      <Card>
        <CardHeader className="pb-1">
          <div className="min-w-0">
            <CardTitle>{t("dash.chartTitle")}</CardTitle>
            <p className="mt-1 text-[13.5px] text-muted-foreground">{t("dash.chartNote")}</p>
          </div>
        </CardHeader>
        <div className="px-3 pt-3 pb-4 md:px-5">
          <SalesChart days={stats.days} />
        </div>
      </Card>

      <div className="grid items-start gap-4 md:grid-cols-3 md:gap-5">
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>{t("dash.byMode")}</CardTitle>
          </CardHeader>
          <BarList
            tone={COLLECTED}
            empty={t("dash.noSales")}
            rows={PAY_MODES.map((m) => ({ id: m, label: t(`pay.${m}`), value: stats.byMode[m] })).sort((a, b) => b.value - a.value)}
          />
        </Card>
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>{t("dash.byMaterial")}</CardTitle>
          </CardHeader>
          <BarList tone={DUE} empty={t("dash.noSales")} rows={stats.byMaterial.slice(0, 6).map((m) => ({ id: m.material, label: material(m.material), value: m.amount }))} />
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>{t("dash.topDues")}</CardTitle>
          </CardHeader>
          {dues.length === 0 ? (
            <p className="px-5 pb-5 text-[15px] text-muted-foreground">{t("dash.noDues")}</p>
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {dues.map((b) => (
                <li key={b.party.key}>
                  <button type="button" onClick={() => onOpenParty(b.party.key)} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-surface focus-visible:bg-surface focus-visible:outline-none">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-bold">{b.party.name}</span>
                      {b.overLimit && <span className="text-[13px] font-semibold text-danger-strong">{t("par.over")}</span>}
                    </span>
                    <span className="tnum shrink-0 text-[15px] font-extrabold">{fmtMoney(b.outstanding)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={onViewParties} className="flex w-full items-center justify-end gap-1.5 border-t border-border px-5 py-3 text-sm font-bold text-primary-strong hover:bg-surface focus-visible:outline-none">
            {t("dash.viewParties")}
            <ArrowRightIcon weight="bold" className="size-4" />
          </button>
        </Card>
      </div>

      {/* Table view: every number the chart shows, also readable without hovering. */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t("dash.daily")}</CardTitle>
          <Button variant="outline" onClick={exportCsv} data-testid="daily-csv">
            <DownloadSimpleIcon weight="bold" className="size-4" />
            {t("dash.csv")}
          </Button>
        </CardHeader>
        <div className="max-h-[26rem] overflow-auto border-t border-border">
          <table className="w-full text-left text-[14px] sm:text-[15px]">
            <thead className="sticky top-0 bg-surface text-sm font-semibold text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5 font-semibold sm:px-4">{t("dash.colDay")}</th>
                <th className="px-2 py-2.5 text-right sm:px-3 font-semibold">{t("dash.colOrders")}</th>
                <th className="px-2 py-2.5 text-right sm:px-3 font-semibold">{t("dash.colSales")}</th>
                <th className="hidden px-2 py-2.5 text-right sm:px-3 font-semibold sm:table-cell">{t("dash.colCollected")}</th>
                <th className="px-2 py-2.5 text-right sm:px-3 font-semibold">{t("dash.colDue")}</th>
                <th className="hidden px-4 py-2.5 text-right font-semibold sm:table-cell">{t("dash.colCash")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {[...stats.days].reverse().map((d) => (
                <tr key={d.start} data-testid="day-row">
                  <td className="px-3 py-2.5 font-semibold whitespace-nowrap sm:px-4">{fmtDay(d.start, lang).replace(", ", " ")}</td>
                  <td className="tnum px-2 py-2.5 text-right sm:px-3">{d.orders}</td>
                  <td className="tnum px-2 py-2.5 text-right sm:px-3 font-bold">{fmtMoney(d.sales)}</td>
                  <td className="tnum hidden px-2 py-2.5 text-right sm:px-3 sm:table-cell">{fmtMoney(d.collected)}</td>
                  <td className={cn("tnum px-2 py-2.5 text-right sm:px-3", d.due > 0 ? "font-bold text-danger-strong" : "text-muted-foreground")}>{fmtMoney(d.due)}</td>
                  <td className="tnum hidden px-4 py-2.5 text-right sm:table-cell">{fmtMoney(d.received)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 border-t-2 border-border bg-card font-extrabold">
              <tr data-testid="day-total">
                <td className="px-3 py-3 sm:px-4">{t("dash.total")}</td>
                <td className="tnum px-2 py-3 text-right sm:px-3">{stats.orders}</td>
                <td className="tnum px-2 py-3 text-right sm:px-3">{fmtMoney(stats.sales)}</td>
                <td className="tnum hidden px-2 py-3 text-right sm:px-3 sm:table-cell">{fmtMoney(stats.collected)}</td>
                <td className="tnum px-2 py-3 text-right sm:px-3">{fmtMoney(stats.due)}</td>
                <td className="tnum hidden px-4 py-3 text-right sm:table-cell">{fmtMoney(stats.received)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  );
}
