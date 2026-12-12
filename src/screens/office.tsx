import { PaperPlaneTiltIcon, SparkleIcon, TrayIcon } from "@phosphor-icons/react";
import { type FormEvent, useMemo, useRef, useState } from "react";
import { OfficeOrderCard } from "@/components/order-card";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, inputClass, Select } from "@/components/ui/field";
import { useI18n } from "@/lib/i18n";
import { MATERIAL_KEYS, type MaterialKey, normalizeVehicle, type Order, parseQty } from "@/lib/store";
import { sync, uid } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const EXAMPLES: { party: string; vehicle: string; material: MaterialKey; qty: string }[] = [
  { party: "Deshmukh Developers", vehicle: "MH-14-GH-8812", material: "cement_opc53", qty: "50" },
  { party: "Shinde & Sons", vehicle: "MH-12-RT-3305", material: "sand_river", qty: "2" },
  { party: "Gaikwad Constructions", vehicle: "MH-13-DE-6074", material: "steel_tmt12", qty: "1.5" },
  { party: "Kulkarni Realty", vehicle: "MH-11-BQ-1198", material: "bricks_red", qty: "2000" },
];
const KNOWN_PARTIES = ["Patil Builders", "Jadhav Constructions", "Kale Infra", "Deshmukh Developers", "Shinde & Sons"];

function OrderForm({ orders }: { orders: Order[] }) {
  const { t, material, unit } = useI18n();
  const toast = useToast();
  const [party, setParty] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [mat, setMat] = useState<MaterialKey>("cement_opc53");
  const [qty, setQty] = useState("");
  const [tried, setTried] = useState(false);
  const partyRef = useRef<HTMLInputElement>(null);
  const exampleIdx = useRef(0);

  const parties = useMemo(
    () => [...new Set([...orders.map((o) => o.party), ...KNOWN_PARTIES])].slice(0, 12),
    [orders],
  );
  const qtyNum = parseQty(qty);
  const normVehicle = normalizeVehicle(vehicle);
  const errors = {
    party: party.trim() ? undefined : t("err.party"),
    vehicle: normVehicle ? undefined : t("err.vehicle"),
    qty: qtyNum !== null ? undefined : t("err.qty"),
  };
  const show = (k: keyof typeof errors) => (tried ? errors[k] : undefined);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (errors.party || errors.vehicle || errors.qty || !normVehicle || qtyNum === null) return;
    const before = sync.getState().seq;
    sync.dispatch({
      type: "approve",
      id: uid(),
      at: Date.now(),
      party,
      vehicle: normVehicle,
      material: mat,
      qty: qtyNum,
    });
    toast(t("toast.sent", { no: before + 1 }));
    setParty("");
    setVehicle("");
    setQty("");
    setTried(false);
    partyRef.current?.focus();
  }

  function fill() {
    const ex = EXAMPLES[exampleIdx.current++ % EXAMPLES.length]!;
    setParty(ex.party);
    setVehicle(ex.vehicle);
    setMat(ex.material);
    setQty(ex.qty);
    setTried(false);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("form.title")}</CardTitle>
        <Button variant="ghost" size="sm" className="-mr-2 text-primary-strong hover:bg-primary-soft" onClick={fill}>
          <SparkleIcon weight="fill" />
          {t("form.fill")}
        </Button>
      </CardHeader>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 border-t border-border p-5">
        <Field label={t("form.party")} error={show("party")}>
          {(id, invalid) => (
            <>
              <input
                id={id}
                ref={partyRef}
                list="parties"
                value={party}
                onChange={(e) => setParty(e.target.value)}
                placeholder={t("form.partyPh")}
                aria-invalid={invalid}
                autoComplete="off"
                maxLength={60}
                className={inputClass}
              />
              <datalist id="parties">
                {parties.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label={t("form.vehicle")} error={show("vehicle")}>
          {(id, invalid) => (
            <input
              id={id}
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value.toUpperCase())}
              placeholder={t("form.vehiclePh")}
              aria-invalid={invalid}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={16}
              className={cn(inputClass, "font-mono tracking-wide")}
            />
          )}
        </Field>
        <Field label={t("form.material")}>
          {(id) => (
            <Select id={id} value={mat} onChange={(e) => setMat(e.target.value as MaterialKey)}>
              {MATERIAL_KEYS.map((m) => (
                <option key={m} value={m}>
                  {material(m)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t("form.qty")} error={show("qty")}>
          {(id, invalid) => (
            <div className="relative">
              <input
                id={id}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder={t("form.qtyPh")}
                aria-invalid={invalid}
                inputMode="decimal"
                autoComplete="off"
                maxLength={9}
                className={cn(inputClass, "tnum pr-24 text-lg font-bold")}
              />
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 rounded-lg bg-muted px-2.5 py-1 text-sm font-bold text-body">
                {unit(mat, qtyNum ?? 2)}
              </span>
            </div>
          )}
        </Field>
        <Button type="submit" variant="success" size="xl" className="w-full text-[17px]">
          <PaperPlaneTiltIcon weight="fill" className="size-5" />
          {t("form.approve")}
        </Button>
        <p className="text-center text-sm text-muted-foreground">{t("form.hint")}</p>
      </form>
    </Card>
  );
}

export function OfficeOrders({ orders }: { orders: Order[] }) {
  const { t } = useI18n();
  const live = orders;
  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(320px,400px)_1fr] md:gap-6">
      <OrderForm orders={orders} />
      <section aria-labelledby="live-title" className="min-w-0">
        <h2 id="live-title" className="mb-3 flex items-center gap-2 text-lg font-bold tracking-[-0.01em]">
          <span className="size-2.5 animate-pulse-dot rounded-full bg-success" />
          {t("live.title")}
        </h2>
        {live.length === 0 ? (
          <Card className="grid place-items-center gap-2 px-6 py-14 text-center">
            <TrayIcon weight="duotone" className="size-10 text-muted-foreground" />
            <p className="text-lg font-bold">{t("live.empty")}</p>
            <p className="max-w-xs text-[15px] text-muted-foreground">{t("live.emptySub")}</p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {live.map((o) => (
              <OfficeOrderCard key={o.id} order={o} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
