import {
  BellRingingIcon,
  CheckCircleIcon,
  PrinterIcon,
  SpeakerHighIcon,
  SpeakerSlashIcon,
  TruckIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { SlipModal } from "@/components/slip-modal";
import { STATUS_STYLE, StatusBadge, VehiclePlate } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fmtQty, fmtTime, slipNo } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Order } from "@/lib/store";
import { beep, useAudioReady, vibrate } from "@/lib/sound";
import { sync } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const NEW_FLASH_MS = 8000;

function QueueCard({ order, onPrint }: { order: Order; onPrint: (id: string) => void }) {
  const { t, material, unit } = useI18n();
  const toast = useToast();
  const printed = order.status === "printed";
  const isNew = order.status === "pending" && order.printCount === 0;
  const fresh = isNew && Date.now() - order.approvedAt < NEW_FLASH_MS;

  function out() {
    sync.dispatch({ type: "dispatch", id: order.id, at: Date.now() });
    toast(t("toast.out", { no: order.no }), {
      label: t("toast.undo"),
      run: () => {
        sync.dispatch({ type: "undo", id: order.id, at: Date.now() });
        toast(t("toast.undone", { no: order.no }));
      },
    });
  }

  return (
    <li
      key={`${order.id}-${order.status}`}
      data-testid={`queue-${order.no}`}
      data-status={order.status}
      className={cn(
        "relative overflow-hidden rounded-2xl border-2 bg-card py-4 pr-4 pl-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
        printed ? "border-info/50" : "border-primary/60",
        fresh && "animate-flash",
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-2.5", STATUS_STYLE[order.status].bar)} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="tnum text-base font-extrabold text-body">#{slipNo(order.no)}</span>
        {isNew && (
          <span className="animate-pulse-dot rounded-md bg-primary px-2 py-0.5 text-xs font-extrabold tracking-wide text-white">
            {t("g.new")}
          </span>
        )}
        <span className="tnum text-sm text-muted-foreground">{fmtTime(order.approvedAt)}</span>
        <StatusBadge status={order.status} className="ml-auto" />
      </div>

      <p className="mt-3 text-sm font-semibold text-muted-foreground">{t("form.party")}</p>
      <p className="text-2xl leading-tight font-extrabold break-words">{order.party}</p>

      <div className="mt-3 flex items-center gap-3">
        <span className="text-sm font-semibold text-muted-foreground">{t("form.vehicle")}</span>
        <VehiclePlate className="text-lg">{order.vehicle}</VehiclePlate>
      </div>

      <div className="mt-4 rounded-xl bg-surface p-3.5">
        <p className="text-sm font-semibold text-muted-foreground">{t("g.loadExact")}</p>
        <p className="mt-0.5 text-xl leading-tight font-bold">{material(order.material)}</p>
        <p className="tnum text-[40px] leading-tight font-black tracking-[-0.02em] text-ink">
          {fmtQty(order.qty)} <span className="text-3xl font-extrabold">{unit(order.material, order.qty)}</span>
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Button
          size="xl"
          variant={printed ? "outline" : "default"}
          className="h-16 w-full text-lg"
          onClick={() => onPrint(order.id)}
        >
          <PrinterIcon weight="fill" className="size-6" />
          {printed ? t("g.reprint") : t("g.print")}
        </Button>
        <Button size="xl" variant="success" className="h-16 w-full text-lg" disabled={!printed} onClick={out}>
          <TruckIcon weight="fill" className="size-6" />
          {t("g.out")}
        </Button>
      </div>
      <p
        className={cn(
          "mt-2.5 text-center text-[15px] font-semibold",
          printed ? "text-info-strong" : "text-muted-foreground",
        )}
      >
        {printed ? t("g.readyOut") : t("g.printFirst")}
      </p>
    </li>
  );
}

export function GodownQueue({ orders }: { orders: Order[] }) {
  const { t, material, unit } = useI18n();
  const [printing, setPrinting] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const audioReady = useAudioReady();

  const queue = orders.filter((o) => o.status === "pending" || o.status === "printed").sort((a, b) => b.no - a.no);
  const waitingNew = queue.filter((o) => o.status === "pending" && o.printCount === 0).length;
  const recent = orders
    .filter((o) => o.status === "dispatched")
    .sort((a, b) => (b.dispatchedAt ?? 0) - (a.dispatchedAt ?? 0))
    .slice(0, 3);

  // Beep + buzz when an approved order arrives while this screen is open.
  const known = useRef<Set<string> | null>(null);
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;
  useEffect(() => {
    const ids = new Set(orders.map((o) => o.id));
    const prev = known.current;
    known.current = ids;
    if (!prev) return;
    const arrived = orders.some((o) => !prev.has(o.id) && o.status === "pending");
    if (arrived) {
      vibrate();
      if (soundRef.current) beep();
    }
  }, [orders]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setSoundOn((s) => !s)}
          aria-pressed={soundOn}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-input bg-card px-3.5 text-[15px] font-semibold whitespace-nowrap hover:bg-surface"
        >
          {soundOn ? (
            <SpeakerHighIcon weight="fill" className="size-5 text-primary" />
          ) : (
            <SpeakerSlashIcon weight="fill" className="size-5 text-muted-foreground" />
          )}
          {soundOn ? t("g.soundOn") : t("g.soundOff")}
        </button>
        {soundOn && !audioReady && <p className="text-right text-xs text-muted-foreground">{t("g.soundTap")}</p>}
      </div>

      {waitingNew > 0 && (
        <div
          role="alert"
          data-testid="new-order-alert"
          className="flex items-center gap-3 rounded-2xl bg-primary px-4 py-4 text-white shadow-[0_4px_14px_rgba(247,107,21,0.35)]"
        >
          <BellRingingIcon weight="fill" className="size-8 shrink-0 animate-pulse-dot" />
          <p className="text-xl leading-tight font-extrabold">
            {waitingNew > 1 ? t("g.alertMany", { n: waitingNew }) : t("g.alert")}
          </p>
        </div>
      )}

      {queue.length === 0 ? (
        <Card className="grid place-items-center gap-2 px-6 py-14 text-center">
          <CheckCircleIcon weight="fill" className="size-14 text-success" />
          <p className="text-xl font-extrabold">{t("g.emptyTitle")}</p>
          <p className="max-w-xs text-[15px] text-muted-foreground">{t("g.emptySub")}</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {queue.map((o) => (
            <QueueCard key={o.id} order={o} onPrint={setPrinting} />
          ))}
        </ul>
      )}

      {recent.length > 0 && (
        <section className="mt-2">
          <h2 className="mb-2 text-sm font-bold tracking-wide text-muted-foreground uppercase">{t("g.recent")}</h2>
          <ul className="flex flex-col gap-2">
            {recent.map((o) => (
              <li
                key={o.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-3 text-[15px]"
              >
                <CheckCircleIcon weight="fill" className="size-5 shrink-0 text-success" />
                <span className="min-w-0 flex-1 truncate">
                  <span className="tnum font-bold">#{o.no}</span> · {o.party}
                  <span className="block truncate text-sm text-muted-foreground">
                    {fmtQty(o.qty)} {unit(o.material, o.qty)} {material(o.material)}
                  </span>
                </span>
                <span className="tnum shrink-0 text-sm font-semibold text-success-strong">{fmtTime(o.dispatchedAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {printing && <SlipModal key={printing} orderId={printing} onClose={() => setPrinting(null)} />}
    </div>
  );
}
