import {
  BellRingingIcon,
  CameraIcon,
  CaretDownIcon,
  CheckCircleIcon,
  ClockIcon,
  PencilSimpleIcon,
  PrinterIcon,
  SpeakerHighIcon,
  SpeakerSlashIcon,
  TruckIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { ItemLines, ItemSummary } from "@/components/item-lines";
import { PhotoThumb } from "@/components/photo";
import { SlipModal } from "@/components/slip-modal";
import { STAT_TONES, Stat } from "@/components/summary";
import { STATUS_STYLE, StatusBadge, VehiclePlate } from "@/components/status";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inputClass } from "@/components/ui/field";
import { fmtTime, slipNo } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { compressImage, samplePhoto } from "@/lib/photo";
import { normalizeVehicle, type Order } from "@/lib/store";
import { beep, useAudioReady, vibrate } from "@/lib/sound";
import { sync } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const NEW_FLASH_MS = 8000;

/** Optional loading-photo proof. Rear camera on phones; one-tap sample image for laptop demos. */
function PhotoProof({ order }: { order: Order }) {
  const { t } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const title = `${slipNo(order.no)} · ${order.vehicle}`;

  const attach = (photo: string | null) => {
    sync.dispatch({ type: "photo", id: order.id, at: Date.now(), photo });
    if (photo) toast(t("toast.photo"));
  };

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file) return;
    setBusy(true);
    try {
      attach(await compressImage(file));
    } catch {
      toast(t("g.photoBad"));
    } finally {
      setBusy(false);
    }
  }

  const picker = (label: string, variant: "outline" | "ghost", extra?: string) => (
    <label
      className={cn(
        buttonVariants({ variant, size: "lg" }),
        "cursor-pointer has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
        busy && "pointer-events-none opacity-60",
        extra,
      )}
    >
      <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} data-testid="photo-input" />
      <CameraIcon weight="fill" className="size-5 text-primary" />
      {busy ? t("g.photoBusy") : label}
    </label>
  );

  if (order.photo) {
    return (
      <div data-testid="photo-proof" className="flex items-center gap-3 rounded-xl border border-success/40 bg-success-soft p-2.5">
        <PhotoThumb src={order.photo} title={title} className="size-16" />
        <p className="min-w-0 flex-1 text-[15px] leading-tight font-bold text-success-strong">
          <CheckCircleIcon weight="fill" className="mr-1 -mt-0.5 inline size-5" />
          {t("g.photoLabel")}
        </p>
        <label className={cn(buttonVariants({ variant: "outline", size: "sm" }), "cursor-pointer")}>
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} />
          {t("g.photoRetake")}
        </label>
        <button
          type="button"
          aria-label={t("g.photoRemove")}
          onClick={() => attach(null)}
          className="grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger-strong"
        >
          <XIcon weight="bold" className="size-4" />
        </button>
      </div>
    );
  }
  return (
    <div data-testid="photo-proof" className="flex flex-col items-center gap-1">
      {picker(t("g.photoAdd"), "outline", "w-full")}
      <button
        type="button"
        data-testid="photo-sample"
        onClick={() => attach(samplePhoto(order.vehicle))}
        className="h-9 rounded-lg px-3 text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        {t("g.photoSample")}
      </button>
    </div>
  );
}

function QueueCard({ order, onPrint }: { order: Order; onPrint: (id: string) => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const printed = order.status === "printed";
  const isNew = order.status === "pending" && order.printCount === 0;
  const fresh = isNew && Date.now() - order.approvedAt < NEW_FLASH_MS;

  // Vehicle: blank from the office -> the input is always shown; otherwise only while changing it.
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [bad, setBad] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const showInput = !order.vehicle || editing;

  function saveVehicle(): boolean {
    const v = normalizeVehicle(draft);
    if (!v) {
      setBad(true);
      inputRef.current?.focus();
      return false;
    }
    if (v !== order.vehicle) {
      sync.dispatch({ type: "vehicle", id: order.id, at: Date.now(), vehicle: v });
      toast(t("toast.vehicle", { v }));
    }
    setEditing(false);
    setDraft("");
    setBad(false);
    return true;
  }

  function print() {
    // A number typed but not yet saved is saved by the print tap, so the slip always carries it.
    if (showInput && (draft.trim() || !order.vehicle) && !saveVehicle()) return;
    onPrint(order.id);
  }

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

      <p className="mt-2.5 text-2xl leading-tight font-extrabold break-words">{order.party}</p>

      {showInput ? (
        <div className="mt-3" data-testid="vehicle-entry">
          <label htmlFor={`veh-${order.id}`} className="text-[15px] font-bold text-body">
            {t("g.vehicleEnter")}
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id={`veh-${order.id}`}
              ref={inputRef}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value.toUpperCase());
                setBad(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveVehicle();
              }}
              placeholder="MH-13-AB-4521"
              aria-invalid={bad}
              aria-describedby={bad ? `veh-err-${order.id}` : undefined}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={16}
              className={cn(
                inputClass,
                "h-14 flex-1 border-2 border-ink/70 font-mono text-xl font-bold tracking-wider placeholder:font-mono placeholder:text-base placeholder:font-normal placeholder:tracking-normal",
              )}
            />
            {editing && (
              <Button
                variant="outline"
                size="xl"
                aria-label={t("g.vehicleCancel")}
                onClick={() => {
                  setEditing(false);
                  setDraft("");
                  setBad(false);
                }}
              >
                <XIcon weight="bold" className="size-5" />
              </Button>
            )}
          </div>
          {bad && (
            <p id={`veh-err-${order.id}`} role="alert" className="mt-1.5 text-sm font-semibold text-danger-strong">
              {t("g.vehicleBad")}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-3">
          <span className="text-sm font-semibold text-muted-foreground">{t("form.vehicle")}</span>
          <VehiclePlate className="text-lg">{order.vehicle}</VehiclePlate>
          <button
            type="button"
            onClick={() => {
              setDraft(order.vehicle);
              setEditing(true);
            }}
            aria-label={t("g.vehicleEdit")}
            title={t("g.vehicleEdit")}
            className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <PencilSimpleIcon weight="bold" className="size-5" />
          </button>
        </div>
      )}

      <div className="mt-4 rounded-xl bg-surface px-3.5 pt-3 pb-1.5">
        <p className="text-sm font-semibold text-muted-foreground">{t("g.loadExact")}</p>
        <ItemLines items={order.items} size="xl" />
      </div>

      {/* One clear next step: Print first; after printing, Photo (optional) -> Material Out. */}
      <div className="mt-4 flex flex-col gap-3">
        {printed ? (
          <>
            <PhotoProof order={order} />
            <Button size="xl" variant="success" className="h-16 w-full text-xl" onClick={out} data-testid="material-out">
              <TruckIcon weight="fill" className="size-6" />
              {t("g.out")}
            </Button>
            <Button variant="outline" className="h-11 self-center px-5" onClick={print} data-testid="reprint">
              <PrinterIcon weight="bold" className="size-4" />
              {t("g.reprint")}
            </Button>
          </>
        ) : (
          <Button size="xl" className="h-16 w-full text-xl" onClick={print} data-testid="print-slip">
            <PrinterIcon weight="fill" className="size-6" />
            {t("g.print")}
          </Button>
        )}
      </div>
    </li>
  );
}

function SoundButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      data-testid="sound-toggle"
      className="flex w-[4.5rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-input bg-card px-1 text-center text-[11.5px] leading-tight font-semibold hover:bg-surface md:w-28 md:flex-row md:gap-2 md:text-sm"
    >
      {on ? (
        <SpeakerHighIcon weight="fill" className="size-5 text-primary" />
      ) : (
        <SpeakerSlashIcon weight="fill" className="size-5 text-muted-foreground" />
      )}
      {on ? t("g.soundOn") : t("g.soundOff")}
    </button>
  );
}

export function GodownQueue({ orders }: { orders: Order[] }) {
  const { t } = useI18n();
  const [printing, setPrinting] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [showDone, setShowDone] = useState(false);
  const audioReady = useAudioReady();

  const queue = orders.filter((o) => o.status === "pending" || o.status === "printed").sort((a, b) => b.no - a.no);
  const waitingNew = queue.filter((o) => o.status === "pending" && o.printCount === 0).length;
  const done = orders
    .filter((o) => o.status === "dispatched")
    .sort((a, b) => (b.dispatchedAt ?? 0) - (a.dispatchedAt ?? 0));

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
      <div className="flex gap-2" data-testid="godown-stats">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
          <Stat label={t("g.statPending")} value={queue.length} Icon={ClockIcon} {...STAT_TONES.waiting} testId="stat-pending" />
          <Stat label={t("g.statDone")} value={done.length} Icon={CheckCircleIcon} {...STAT_TONES.done} testId="stat-done" />
        </div>
        <SoundButton on={soundOn} onToggle={() => setSoundOn((s) => !s)} />
      </div>
      {soundOn && !audioReady && <p className="-mt-2 text-right text-xs text-muted-foreground">{t("g.soundTap")}</p>}

      {waitingNew > 0 && (
        <div
          role="alert"
          data-testid="new-order-alert"
          className="flex items-center gap-3 rounded-2xl bg-primary px-4 py-3.5 text-white shadow-[0_4px_14px_rgba(247,107,21,0.35)]"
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

      <section className="mt-1" data-testid="dispatched-today">
        <button
          type="button"
          onClick={() => setShowDone((s) => !s)}
          aria-expanded={showDone}
          aria-controls="dispatched-list"
          className="flex h-12 w-full items-center gap-2 rounded-xl border border-border bg-card px-4 text-left text-[15px] font-bold hover:bg-surface"
        >
          <CheckCircleIcon weight="fill" className="size-5 text-success" />
          <span className="min-w-0 flex-1 truncate">{t("g.recent")}</span>
          <span className="tnum rounded-full bg-success-soft px-2.5 text-sm leading-6 text-success-strong">{done.length}</span>
          <CaretDownIcon weight="bold" className={cn("size-4 text-muted-foreground transition-transform", showDone && "rotate-180")} />
        </button>
        {showDone && (
          <ul id="dispatched-list" className="mt-2 flex flex-col gap-2">
            {done.length === 0 && <li className="px-2 py-3 text-center text-[15px] text-muted-foreground">{t("log.empty")}</li>}
            {done.map((o) => (
              <li key={o.id} className="flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-3 text-[15px]">
                <PhotoThumb src={o.photo} title={`${slipNo(o.no)} · ${o.vehicle}`} className="size-11" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">
                    <span className="tnum font-bold">{slipNo(o.no)}</span> · {o.party}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {o.vehicle && <span className="font-mono">{o.vehicle} · </span>}
                    <ItemSummary items={o.items} />
                  </span>
                </span>
                <span className="tnum shrink-0 text-sm font-semibold text-success-strong">{fmtTime(o.dispatchedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {printing && <SlipModal key={printing} orderId={printing} onClose={() => setPrinting(null)} />}
    </div>
  );
}
