import { type FormEvent, useState } from "react";
import { moneyInput, parseMoney } from "@/lib/money";
import { findParty, type Party } from "@/lib/store";
import { useDemoState } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { sync } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { Button } from "./ui/button";
import { Field, inputClass } from "./ui/field";
import { Modal } from "./ui/modal";

/** Blank means zero; anything else must be a valid amount. Null = invalid. */
const optionalMoney = (raw: string) => (raw.trim() === "" ? 0 : parseMoney(raw));

function PartyForm({ party, onDone }: { party?: Party | undefined; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const state = useDemoState();
  const [name, setName] = useState(party?.name ?? "");
  const [phone, setPhone] = useState(party?.phone ?? "");
  const [opening, setOpening] = useState(party?.opening ? moneyInput(party.opening) : "");
  const [limit, setLimit] = useState(party?.limit ? moneyInput(party.limit) : "");
  const [tried, setTried] = useState(false);
  const o = optionalMoney(opening);
  const l = optionalMoney(limit);
  const errors = {
    name: !name.trim() ? t("err.party") : !party && findParty(state, name) ? t("pf.exists") : undefined,
    opening: o === null ? t("pf.badAmount") : undefined,
    limit: l === null ? t("pf.badAmount") : undefined,
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (errors.name || o === null || l === null) return;
    sync.dispatch({ type: "party", at: Date.now(), name, phone, opening: o, limit: l });
    toast(t("toast.partySaved", { name: party?.name ?? name.trim() }));
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 pt-1 pb-2">
      <Field label={t("pf.name")} error={tried ? errors.name : undefined}>
        {(id, invalid) => (
          <input
            id={id}
            data-testid="pf-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={!!party}
            maxLength={60}
            autoComplete="off"
            aria-invalid={invalid}
            className={inputClass}
          />
        )}
      </Field>
      <Field label={t("pf.phone")}>
        {(id) => (
          <input id={id} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={16} autoComplete="off" className={inputClass} />
        )}
      </Field>
      <Field label={t("pf.opening")} error={tried ? errors.opening : undefined}>
        {(id, invalid) => (
          <>
            <input id={id} value={opening} onChange={(e) => setOpening(e.target.value)} inputMode="decimal" maxLength={12} autoComplete="off" aria-invalid={invalid} className={`${inputClass} tnum`} />
            <p className="text-sm text-muted-foreground">{t("pf.openingHelp")}</p>
          </>
        )}
      </Field>
      <Field label={t("pf.limit")} error={tried ? errors.limit : undefined}>
        {(id, invalid) => (
          <>
            <input id={id} value={limit} onChange={(e) => setLimit(e.target.value)} inputMode="decimal" maxLength={12} autoComplete="off" aria-invalid={invalid} className={`${inputClass} tnum`} />
            <p className="text-sm text-muted-foreground">{t("pf.limitHelp")}</p>
          </>
        )}
      </Field>
      <Button type="submit" size="xl" className="w-full text-[17px]" data-testid="pf-save">
        {t("pf.save")}
      </Button>
    </form>
  );
}

/** Add a party, or edit phone / opening balance / credit limit of an existing one. */
export function PartyModal({ party, open, onOpenChange }: { party?: Party | undefined; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useI18n();
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={party ? t("pf.titleEdit") : t("pf.titleNew")} closeLabel={t("par.close")}>
      <PartyForm party={party} onDone={() => onOpenChange(false)} />
    </Modal>
  );
}
