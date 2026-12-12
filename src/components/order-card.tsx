import { XCircleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { fmtQty, fmtTime, slipNo } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Order } from "@/lib/store";
import { sync } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { ConfirmModal } from "./confirm";
import { STATUS_STYLE, StatusBadge, VehiclePlate } from "./status";
import { Button } from "./ui/button";

const FRESH_MS = 6000;

/** Office-side card in the Live Dispatch Status list. Flashes when its status just changed. */
export function OfficeOrderCard({ order }: { order: Order }) {
  const { t, material, unit } = useI18n();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const fresh = Date.now() - order.updatedAt < FRESH_MS;
  const flash = fresh ? (order.status === "dispatched" ? "animate-flash-green" : "animate-flash") : "";
  const cancellable = order.status === "pending" || order.status === "printed";
  return (
    <li
      key={`${order.id}-${order.status}-${order.printCount}`}
      data-testid={`order-${order.no}`}
      data-status={order.status}
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border bg-card py-4 pr-4 pl-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
        flash,
        order.status === "cancelled" && "opacity-70",
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1.5", STATUS_STYLE[order.status].bar)} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="tnum text-sm font-bold text-muted-foreground">
            #{order.no} · {t("o.slip")} {slipNo(order.no)}
          </p>
          <p className="mt-0.5 text-[17px] leading-snug font-bold break-words">{order.party}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <p className={cn("mt-2 flex flex-wrap items-baseline gap-x-2", order.status === "cancelled" && "line-through")}>
        <span className="tnum text-2xl leading-tight font-extrabold tracking-[-0.02em]">
          {fmtQty(order.qty)} {unit(order.material, order.qty)}
        </span>
        <span className="text-lg leading-tight font-semibold text-body">{material(order.material)}</span>
      </p>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <VehiclePlate>{order.vehicle}</VehiclePlate>
        <dl className="tnum flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
          <div className="flex gap-1.5">
            <dt>{t("o.approved")}</dt>
            <dd className="font-semibold text-body">{fmtTime(order.approvedAt)}</dd>
          </div>
          {order.printedAt && (
            <div className="flex gap-1.5">
              <dt>{t("o.printed")}</dt>
              <dd className="font-semibold text-info-strong">{fmtTime(order.printedAt)}</dd>
            </div>
          )}
          {order.dispatchedAt && (
            <div className="flex gap-1.5">
              <dt>{t("o.out")}</dt>
              <dd className="font-semibold text-success-strong">{fmtTime(order.dispatchedAt)}</dd>
            </div>
          )}
        </dl>
      </div>
      {cancellable && (
        <div className="mt-3 border-t border-border pt-2.5">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2 h-10 text-danger-strong hover:bg-danger-soft"
            onClick={() => setConfirm(true)}
          >
            <XCircleIcon weight="bold" />
            {t("o.cancel")}
          </Button>
        </div>
      )}
      <ConfirmModal
        open={confirm}
        onOpenChange={setConfirm}
        title={t("o.cancel")}
        body={t("o.cancelConfirm", { no: order.no })}
        yes={t("o.cancelYes")}
        no={t("o.keep")}
        onYes={() => {
          sync.dispatch({ type: "cancel", id: order.id, at: Date.now() });
          toast(t("toast.cancelled", { no: order.no }));
        }}
      />
    </li>
  );
}
