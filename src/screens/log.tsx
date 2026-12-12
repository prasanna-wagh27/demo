import { DownloadSimpleIcon, SealCheckIcon } from "@phosphor-icons/react";
import { ItemLines } from "@/components/item-lines";
import { PhotoThumb } from "@/components/photo";
import { VehiclePlate } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { downloadCsv, gateLogCsv } from "@/lib/csv";
import { fmtTime, slipNo } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Order } from "@/lib/store";
import { useToast } from "@/lib/toast";

const COLS = ["log.colSlip", "log.colVehicle", "log.colItems", "log.colOut"] as const;

function Vehicle({ o }: { o: Order }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-2.5">
      <PhotoThumb src={o.photo} title={`${slipNo(o.no)} · ${o.vehicle}`} />
      {o.vehicle ? <VehiclePlate className="text-sm whitespace-nowrap">{o.vehicle}</VehiclePlate> : <span className="text-muted-foreground">{t("photo.none")}</span>}
    </div>
  );
}

/** Daily Gate-Out Log: only loads that actually left the gate, each matching an office approval. */
export function GateLog({ orders }: { orders: Order[] }) {
  const { t } = useI18n();
  const toast = useToast();
  const rows = orders
    .filter((o) => o.status === "dispatched")
    .sort((a, b) => (b.dispatchedAt ?? 0) - (a.dispatchedAt ?? 0));

  function exportCsv() {
    if (rows.length === 0) {
      toast(t("log.exportNone"));
      return;
    }
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    downloadCsv(`gate-out-log-${stamp}.csv`, gateLogCsv(rows));
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        data-testid="gate-check"
        className="flex items-start gap-3 rounded-2xl border border-success/40 bg-success-soft p-3.5 text-success-strong"
      >
        <SealCheckIcon weight="fill" className="size-6 shrink-0 text-success" />
        <p className="text-[15px] leading-snug font-bold">
          {rows.length > 0 ? t("log.gateOk", { n: rows.length }) : t("log.gateNone")}
        </p>
      </div>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold tracking-[-0.01em]">{t("log.title")}</h2>
        <Button variant="outline" size="default" data-testid="export-csv" onClick={exportCsv} disabled={rows.length === 0}>
          <DownloadSimpleIcon weight="bold" className="size-4" />
          {t("log.export")}
        </Button>
      </div>

      {rows.length === 0 ? (
        <Card className="px-6 py-12 text-center text-lg font-bold text-muted-foreground">{t("log.empty")}</Card>
      ) : (
        <>
          {/* Desktop / tablet: 4 columns */}
          <Card className="hidden md:block">
            <table className="w-full table-fixed text-left text-[15px]">
              <thead className="bg-surface text-sm font-semibold text-muted-foreground">
                <tr>
                  {COLS.map((c, i) => (
                    <th key={c} className={`px-4 py-3 font-semibold ${i === 3 ? "w-[16%] text-right" : i === 2 ? "w-[34%]" : "w-[25%]"}`}>
                      {t(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((o) => (
                  <tr key={o.id} data-testid={`log-${o.no}`} className="align-middle">
                    <td className="px-4 py-3">
                      <p className="tnum text-[13px] font-bold text-muted-foreground">{slipNo(o.no)}</p>
                      <p className="leading-snug font-bold break-words">{o.party}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Vehicle o={o} />
                    </td>
                    <td className="px-4 py-2">
                      <ItemLines items={o.items} size="sm" />
                    </td>
                    <td className="tnum px-4 py-3 text-right font-bold whitespace-nowrap text-success-strong">
                      {fmtTime(o.dispatchedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Mobile: the same four blocks, stacked in a card */}
          <ul className="flex flex-col gap-3 md:hidden">
            {rows.map((o) => (
              <li key={o.id} data-testid={`log-${o.no}`} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="tnum text-[13px] font-bold text-muted-foreground">{slipNo(o.no)}</p>
                    <p className="text-[17px] leading-snug font-bold break-words">{o.party}</p>
                  </div>
                  <p className="tnum shrink-0 text-right text-sm text-muted-foreground">
                    {t("log.colOut")}
                    <span className="block text-base font-bold text-success-strong">{fmtTime(o.dispatchedAt)}</span>
                  </p>
                </div>
                <div className="mt-2.5">
                  <Vehicle o={o} />
                </div>
                <ItemLines items={o.items} className="mt-2 border-t border-border pt-1" />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
