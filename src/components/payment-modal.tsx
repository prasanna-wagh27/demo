import { type FormEvent, useState } from "react";
import type { PartyBook } from "@/lib/books";
import { fmtMoney, moneyInput, parseMoney } from "@/lib/money";
import { slipNo } from "@/lib/format";
import { useBooks } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import type { PayMode } from "@/lib/store";
import { sync, uid } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { ModeChips } from "./pay";
import { Button } from "./ui/button";
import { Field, inputClass, Select } from "./ui/field";
import { Modal } from "./ui/modal";

function PaymentForm({ book, orderId, onDone }: { book: PartyBook; orderId?: string | undefined; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const books = useBooks();
  const open = book.orders.filter((o) => (books.byOrder.get(o.id)?.due ?? 0) > 0);
  const start = orderId ? books.byOrder.get(orderId)?.due : book.outstanding;
  const [target, setTarget] = useState(orderId ?? "account");
  const [amount, setAmount] = useState(start && start > 0 ? moneyInput(start) : "");
  const [mode, setMode] = useState<PayMode>("upi");
  const [ref, setRef] = useState("");
  const [tried, setTried] = useState(false);
  const paise = parseMoney(amount);
  const due = target === "account" ? Math.max(0, book.outstanding) : (books.byOrder.get(target)?.due ?? 0);

  function pick(next: string) {
    setTarget(next);
    const d = next === "account" ? book.outstanding : (books.byOrder.get(next)?.due ?? 0);
    if (d > 0) setAmount(moneyInput(d));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (paise === null) return;
    sync.dispatch({
      type: "receive",
      id: uid(),
      at: Date.now(),
      party: book.party.name,
      amount: paise,
      mode,
      ref: ref.trim() || undefined,
      orderId: target === "account" ? undefined : target,
    });
    toast(t("toast.paid", { amt: fmtMoney(paise), name: book.party.name }));
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 pt-1 pb-2">
      <Field label={t("rp.amount")} error={tried && paise === null ? t("rp.bad") : undefined}>
        {(id, invalid) => (
          <input
            id={id}
            data-testid="rp-amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={invalid}
            maxLength={12}
            className={`${inputClass} tnum text-lg font-bold`}
          />
        )}
      </Field>
      {due > 0 && (
        <button
          type="button"
          onClick={() => setAmount(moneyInput(due))}
          className="-mt-2 self-start rounded-md px-1 py-1 text-sm font-bold text-primary-strong hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {t("rp.full", { amt: fmtMoney(due) })}
        </button>
      )}
      <div className="flex flex-col gap-1.5">
        <p className="text-[15px] font-semibold text-body">{t("rp.mode")}</p>
        <ModeChips value={mode} onChange={(m) => m !== "credit" && setMode(m)} label={t("rp.mode")} />
      </div>
      <Field label={t("rp.ref")}>
        {(id) => (
          <input
            id={id}
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            placeholder={t("rp.refPh")}
            autoComplete="off"
            maxLength={40}
            className={inputClass}
          />
        )}
      </Field>
      <Field label={t("rp.for")}>
        {(id) => (
          <Select id={id} value={target} onChange={(e) => pick(e.target.value)}>
            <option value="account">{t("rp.onAccount")}</option>
            {open.map((o) => (
              <option key={o.id} value={o.id}>
                {t("rp.order", { no: slipNo(o.no), amt: fmtMoney(books.byOrder.get(o.id)?.due ?? 0) })}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Button type="submit" variant="success" size="xl" className="w-full text-[17px]" data-testid="rp-save">
        {t("rp.save")}
      </Button>
    </form>
  );
}

/** Record money received from a party: on account, or against one bill. */
export function PaymentModal({
  book,
  orderId,
  open,
  onOpenChange,
}: {
  book: PartyBook | undefined;
  orderId?: string | undefined;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <Modal open={open && !!book} onOpenChange={onOpenChange} title={t("rp.title")} description={book?.party.name} closeLabel={t("par.close")}>
      {book && <PaymentForm book={book} orderId={orderId} onDone={() => onOpenChange(false)} />}
    </Modal>
  );
}
