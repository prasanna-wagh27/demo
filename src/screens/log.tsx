import { SealCheckIcon } from "@phosphor-icons/react";
import { StatusBadge, VehiclePlate } from "@/components/status";
import { Card } from "@/components/ui/card";
import { fmtQty, fmtTime, slipNo } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Order } from "@/lib/store";

/** Daily Gate-Out Log: proves every load that left the gate matches an office approval. */
export function GateLog({ orders }: { orders: Order[] }) {
  const { t, material, unit } = useI18n();
  const out = orders.filter((o) => o.status === "dispatched").length;
  return (
    <div className="flex flex-col gap-4">
      <div
        data-testid="gate-check"
        className="flex items-start gap-3 rounded-2xl border border-success/40 bg-success-soft p-4 text-success-strong"
      >
        <SealCheckIcon weight="fill" className="size-7 shrink-0 text-success" />
        <p className="text-[15px] leading-snug font-bold md:text-base">
          {out > 0 ? t("log.gateOk", { n: out }) : t("log.gateNone")}
        </p>
      </div>

      <h2 className="text-lg font-bold tracking-[-0.01em]">{t("log.title")}</h2>

      {orders.length === 0 ? (
        <Card className="px-6 py-12 text-center text-lg font-bold text-muted-foreground">{t("log.empty")}</Card>
      ) : (
        <>
          {/* Desktop / tablet: table */}
          <Card className="hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[15px]">
                <thead className="bg-surface text-sm font-semibold text-muted-foreground">
                  <tr>
                    {(["slip", "party", "vehicle", "material", "qty", "approved", "printed", "out", "status"] as const).map((c) => (
                      <th key={c} className="px-4 py-3 font-semibold whitespace-nowrap">
                        {t(`log.${c}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {orders.map((o) => (
                    <tr key={o.id} data-testid={`log-${o.no}`} className="align-middle">
                      <td className="tnum px-4 py-3.5 font-bold whitespace-nowrap">#{slipNo(o.no)}</td>
                      <td className="px-4 py-3.5 font-semibold">{o.party}</td>
                      <td className="px-4 py-3.5">
                        <VehiclePlate className="text-sm whitespace-nowrap">{o.vehicle}</VehiclePlate>
                      </td>
                      <td className="px-4 py-3.5">{material(o.material)}</td>
                      <td className="tnum px-4 py-3.5 font-bold whitespace-nowrap">
                        {fmtQty(o.qty)} {unit(o.material, o.qty)}
                      </td>
                      <td className="tnum px-4 py-3.5 whitespace-nowrap">{fmtTime(o.approvedAt)}</td>
                      <td className="tnum px-4 py-3.5 whitespace-nowrap">{fmtTime(o.printedAt)}</td>
                      <td className="tnum px-4 py-3.5 font-semibold whitespace-nowrap text-success-strong">
                        {fmtTime(o.dispatchedAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile: cards */}
          <ul className="flex flex-col gap-3 md:hidden">
            {orders.map((o) => (
              <li key={o.id} data-testid={`log-${o.no}`} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="tnum text-sm font-bold text-muted-foreground">#{slipNo(o.no)}</p>
                    <p className="text-[17px] font-bold break-words">{o.party}</p>
                  </div>
                  <StatusBadge status={o.status} />
                </div>
                <p className="mt-1.5 text-lg font-extrabold">
                  {fmtQty(o.qty)} {unit(o.material, o.qty)} <span className="font-semibold text-body">{material(o.material)}</span>
                </p>
                <div className="mt-2">
                  <VehiclePlate className="text-sm">{o.vehicle}</VehiclePlate>
                </div>
                <dl className="tnum mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">{t("log.approved")}</dt>
                    <dd className="font-semibold">{fmtTime(o.approvedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("log.printed")}</dt>
                    <dd className="font-semibold">{fmtTime(o.printedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("log.out")}</dt>
                    <dd className="font-semibold text-success-strong">{fmtTime(o.dispatchedAt)}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
