import {
  CameraIcon,
  CaretDownIcon,
  CheckCircleIcon,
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
import { StatusBadge, VehiclePlate } from "@/components/status";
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

  const picker = (label: string, className?: string) => (
    <label
      className={cn(
        buttonVariants({ variant: "outline", size: "lg" }),
        "cursor-pointer has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
        busy && "pointer-events-none opacity-60",
        className,
      )}
    >
      <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} data-testid="photo-input" />
      <CameraIcon weight="regular" className="size-5" />
      {busy ? t("g.photoBusy") : label}
    </label>
  );

  if (order.photo) {
    return (
      <div data-testid="photo-proof" className="flex items-center gap-3 rounded-lg bg-success-soft p-2">
        <PhotoThumb src={order.photo} title={title} className="size-12" />
        <p className="min-w-0 flex-1 text-sm leading-tight font-semibold text-success-strong">
          <CheckCircleIcon weight="fill" className="mr-1 -mt-0.5 inline size-4" />
          {t("g.photoLabel")}
        </p>
        <label className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "cursor-pointer text-body")}>
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} />
          {t("g.photoRetake")}
        </label>
        <button
          type="button"
          aria-label={t("g.photoRemove")}
          onClick={() => attach(null)}
          className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-danger-soft hover:text-danger-strong"
        >
          <XIcon weight="bold" className="size-4" />
        </button>
      </div>
    );
  }
  return (
    <div data-testid="photo-proof" className="flex items-center gap-2">
      {picker(t("g.photoAdd"), "flex-1")}
      <button
        type="button"
        data-testid="photo-sample"
        onClick={() => attach(samplePhoto(order.vehicle))}
        className="h-11 shrink-0 rounded-lg px-3 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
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
      className={cn("rounded-xl border bg-card p-4", printed ? "border-info/40" : "border-border", fresh && "animate-flash")}
    >
      <div className="flex items-center gap-2 text-sm">
        <span className="tnum font-semibold">#{slipNo(order.no)}</span>
        <span className="tnum text-muted-foreground">{fmtTime(order.approvedAt)}</span>
        {isNew && <span className="animate-pulse-dot text-xs font-bold text-primary-strong">{t("g.new")}</span>}
        <StatusBadge status={order.status} className="ml-auto" />
      </div>

      <p className="mt-1 text-xl leading-snug font-bold break-words">{order.party}</p>

      {showInput ? (
        <div className="mt-2.5" data-testid="vehicle-entry">
          <label htmlFor={`veh-${order.id}`} className="text-sm font-medium text-body">
            {t("g.vehicleEnter")}
          </label>
          <div className="mt-1 flex gap-2">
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
              className={cn(inputClass, "h-12 flex-1 font-mono text-lg font-semibold tracking-wider placeholder:font-mono placeholder:text-[15px] placeholder:font-normal placeholder:tracking-normal")}
            />
            {editing && (
              <Button
                variant="outline"
                size="lg"
                className="h-12"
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
            <p id={`veh-err-${order.id}`} role="alert" className="mt-1.5 text-sm font-medium text-danger-strong">
              {t("g.vehicleBad")}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-2 flex items-center gap-2">
          <VehiclePlate className="text-base">{order.vehicle}</VehiclePlate>
          <button
            type="button"
            onClick={() => {
              setDraft(order.vehicle);
              setEditing(true);
            }}
            aria-label={t("g.vehicleEdit")}
            title={t("g.vehicleEdit")}
            className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <PencilSimpleIcon weight="regular" className="size-[18px]" />
          </button>
        </div>
      )}

      <ItemLines items={order.items} size="xl" className="mt-2 border-t border-border" />

      {/* One clear next step: Print first; after printing, Photo (optional) -> Material Out. */}
      <div className="mt-2 flex flex-col gap-2.5">
        {printed ? (
          <>
            <PhotoProof order={order} />
            <Button size="xl" variant="success" className="w-full text-[17px]" onClick={out} data-testid="material-out">
              <TruckIcon weight="fill" className="size-5" />
              {t("g.out")}
            </Button>
            <Button variant="ghost" size="sm" className="self-center text-muted-foreground" onClick={print} data-testid="reprint">
              <PrinterIcon weight="regular" className="size-4" />
              {t("g.reprint")}
            </Button>
          </>
        ) : (
          <Button size="xl" className="w-full text-[17px]" onClick={print} data-testid="print-slip">
            <PrinterIcon weight="fill" className="size-5" />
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
      aria-label={t("g.sound")}
      title={t("g.sound")}
      data-testid="sound-toggle"
      className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-body hover:bg-muted"
    >
      {on ? <SpeakerHighIcon weight="fill" className="size-[18px] text-primary" /> : <SpeakerSlashIcon weight="fill" className="size-[18px] text-muted-foreground" />}
      {t("g.sound")}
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
    <div className={cn("mx-auto flex w-full flex-col gap-3", queue.length > 1 ? "max-w-4xl" : "max-w-xl")}>
      <div className="flex items-center justify-between gap-3" data-testid="godown-stats">
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-4 text-sm text-muted-foreground">
          <span data-testid="stat-pending">
            <b className="tnum mr-1 text-xl font-bold text-primary-strong">{queue.length}</b>
            {t("g.statPending")}
          </span>
          <span data-testid="stat-done">
            <b className="tnum mr-1 text-xl font-bold text-success-strong">{done.length}</b>
            {t("g.statDone")}
          </span>
        </p>
        <SoundButton on={soundOn} onToggle={() => setSoundOn((s) => !s)} />
      </div>
      {soundOn && !audioReady && <p className="-mt-1 text-right text-xs text-muted-foreground">{t("g.soundTap")}</p>}

      {queue.length === 0 ? (
        <Card className="grid place-items-center gap-2 px-6 py-12 text-center">
          <CheckCircleIcon weight="fill" className="size-10 text-success" />
          <p className="text-lg font-semibold">{t("g.emptyTitle")}</p>
          <p className="max-w-xs text-[15px] text-muted-foreground">{t("g.emptySub")}</p>
        </Card>
      ) : (
        <ul className="grid items-start gap-3 md:grid-cols-2">
          {queue.map((o) => (
            <QueueCard key={o.id} order={o} onPrint={setPrinting} />
          ))}
        </ul>
      )}

      <section data-testid="dispatched-today">
        <button
          type="button"
          onClick={() => setShowDone((s) => !s)}
          aria-expanded={showDone}
          aria-controls="dispatched-list"
          className="flex h-11 w-full items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-left text-sm font-semibold hover:bg-surface"
        >
          <CheckCircleIcon weight="fill" className="size-4 text-success" />
          <span className="min-w-0 flex-1 truncate">{t("g.recent")}</span>
          <span className="tnum rounded-full bg-success-soft px-2 text-xs leading-5 font-semibold text-success-strong">{done.length}</span>
          <CaretDownIcon weight="bold" className={cn("size-4 text-muted-foreground transition-transform", showDone && "rotate-180")} />
        </button>
        {showDone && (
          <ul id="dispatched-list" className="mt-2 flex flex-col gap-2">
            {done.length === 0 && <li className="px-2 py-3 text-center text-[15px] text-muted-foreground">{t("log.empty")}</li>}
            {done.map((o) => (
              <li key={o.id} className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-[14.5px]">
                <PhotoThumb src={o.photo} title={`${slipNo(o.no)} · ${o.vehicle}`} className="size-10" />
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
