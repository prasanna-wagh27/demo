import { HandCoinsIcon, XCircleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { fmtTime, slipNo } from "@/lib/format";
import { useBooks } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { fmtMoney } from "@/lib/money";
import { partyKey } from "@/lib/party";
import { latestEvent, type Order } from "@/lib/store";
import { sync } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { ConfirmModal } from "./confirm";
import { ItemLines } from "./item-lines";
import { PayBadge } from "./pay";
import { PaymentModal } from "./payment-modal";
import { PhotoThumb } from "./photo";
import { STATUS_STYLE, StatusBadge, VehiclePlate } from "./status";
import { Button } from "./ui/button";

const FRESH_MS = 6000;

const EVENT_STYLE = {
  approved: "text-body",
  printed: "text-info-strong",
  dispatched: "text-success-strong",
  cancelled: "text-muted-foreground",
} as const;

const EVENT_LABEL = { approved: "o.approved", printed: "o.printed", dispatched: "o.out", cancelled: "o.cancelled" } as const;

/** Office-side card in the Today's Orders. Flashes when its status just changed. */
export function OfficeOrderCard({ order }: { order: Order }) {
  const { t } = useI18n();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [collect, setCollect] = useState(false);
  const books = useBooks();
  const money = books.byOrder.get(order.id);
  const party = books.byParty.get(partyKey(order.party));
  const fresh = Date.now() - order.updatedAt < FRESH_MS;
  const flash = fresh ? (order.status === "dispatched" ? "animate-flash-green" : "animate-flash") : "";
  const cancellable = order.status === "pending" || order.status === "printed";
  const last = latestEvent(order);
  return (
    <li
      key={`${order.id}-${order.status}-${order.printCount}`}
      data-testid={`order-${order.no}`}
      data-status={order.status}
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border bg-card py-3.5 pr-4 pl-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
        flash,
        order.status === "cancelled" && "opacity-70",
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1.5", STATUS_STYLE[order.status].bar)} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {/* Slip number plus the ONE latest timestamp for this order. */}
          <p className="tnum text-[13px] text-muted-foreground" data-testid="last-event">
            <span className="font-bold">{slipNo(order.no)}</span> · {t(EVENT_LABEL[last.kind])}{" "}
            <span className={cn("font-bold", EVENT_STYLE[last.kind])}>{fmtTime(last.at)}</span>
          </p>
          <p className="text-[17px] leading-snug font-bold break-words">{order.party}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <ItemLines items={order.items} muted={order.status === "cancelled"} className="mt-1.5" />
      {money && order.status !== "cancelled" && (
        <div data-testid="order-money" className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border pt-2.5">
          <span className="tnum text-[19px] leading-none font-extrabold tracking-[-0.02em]">{fmtMoney(money.total)}</span>
          <PayBadge book={money} />
          {money.due > 0 && (
            <span className="tnum text-sm font-bold text-danger-strong">{t("o.dueLeft", { amt: fmtMoney(money.due) })}</span>
          )}
          {money.due > 0 && (
            <Button variant="outline" size="sm" className="-mr-1 ml-auto h-9 shrink-0" data-testid="collect" onClick={() => setCollect(true)}>
              <HandCoinsIcon weight="bold" />
              {t("o.collect")}
            </Button>
          )}
        </div>
      )}
      <div className="mt-2 flex items-center gap-2.5 border-t border-border pt-2.5">
        <PhotoThumb src={order.photo} title={`${slipNo(order.no)}${order.vehicle ? ` · ${order.vehicle}` : ""}`} className="size-11" />
        {order.vehicle ? (
          <VehiclePlate className="whitespace-nowrap">{order.vehicle}</VehiclePlate>
        ) : (
          <span className="min-w-0 text-sm font-medium text-muted-foreground italic">{t("o.noVehicle")}</span>
        )}
        {cancellable && (
          <Button
            variant="ghost"
            size="sm"
            className="-mr-2 ml-auto h-9 shrink-0 text-danger-strong hover:bg-danger-soft"
            onClick={() => setConfirm(true)}
          >
            <XCircleIcon weight="bold" />
            {t("o.cancel")}
          </Button>
        )}
      </div>
      <PaymentModal book={party} orderId={order.id} open={collect} onOpenChange={setCollect} />
      <ConfirmModal
        open={confirm}
        onOpenChange={setConfirm}
        title={t("o.cancelYes")}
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
