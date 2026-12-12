import { DownloadSimpleIcon, HandCoinsIcon, MagnifyingGlassIcon, PencilSimpleIcon, PlusIcon, TrashIcon, UserCirclePlusIcon } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { ConfirmModal } from "@/components/confirm";
import { PartyModal } from "@/components/party-modal";
import { PayBadge } from "@/components/pay";
import { PaymentModal } from "@/components/payment-modal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inputClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { type LedgerRow, type PartyBook, ledgerRows } from "@/lib/books";
import { downloadCsv, statementCsv } from "@/lib/csv";
import { daysBetween, fmtDate, fmtTime, slipNo } from "@/lib/format";
import { useBooks } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { fmtMoney } from "@/lib/money";
import { sync } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

type Filter = "all" | "dues" | "clear" | "over";
const FILTERS: { id: Filter; key: "par.fAll" | "par.fDues" | "par.fClear" | "par.fOver" }[] = [
  { id: "all", key: "par.fAll" },
  { id: "dues", key: "par.fDues" },
  { id: "clear", key: "par.fClear" },
  { id: "over", key: "par.fOver" },
];
const MATCH: Record<Filter, (b: PartyBook) => boolean> = {
  all: () => true,
  dues: (b) => b.outstanding > 0,
  clear: (b) => b.outstanding <= 0,
  over: (b) => b.overLimit,
};

function Tile({ label, value, tone, testId }: { label: string; value: string; tone?: string; testId: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card px-3.5 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] md:px-4">
      <p className="line-clamp-2 text-[12.5px] leading-tight font-semibold text-muted-foreground md:text-sm">{label}</p>
      <p data-testid={testId} className={cn("tnum mt-1 text-[22px] leading-none font-extrabold tracking-[-0.02em] md:text-[28px]", tone)}>
        {value}
      </p>
    </div>
  );
}

/** Amount owed, or "Clear" / "Advance ₹x" when nothing is owed. */
function Balance({ book, className }: { book: PartyBook; className?: string }) {
  const { t } = useI18n();
  if (book.outstanding > 0) return <span className={cn("tnum font-extrabold", book.overLimit ? "text-danger-strong" : "text-foreground", className)}>{fmtMoney(book.outstanding)}</span>;
  if (book.outstanding < 0) return <span className={cn("tnum font-bold text-info-strong", className)}>{t("par.advance", { amt: fmtMoney(-book.outstanding) })}</span>;
  return <span className={cn("font-bold text-success-strong", className)}>{t("par.clear")}</span>;
}

/** Thin meter: how much of the credit limit is used. Orange up to 80%, red when over. */
function LimitMeter({ book }: { book: PartyBook }) {
  const { t } = useI18n();
  const { limit } = book.party;
  if (limit <= 0) return null;
  const used = Math.max(0, book.outstanding) / limit;
  return (
    <div className="mt-2">
      <div className="h-1.5 rounded-full bg-muted" role="img" aria-label={`${Math.round(used * 100)}%`}>
        <div className={cn("h-full rounded-full", used > 1 ? "bg-destructive" : used > 0.8 ? "bg-warning" : "bg-primary")} style={{ width: `${Math.min(100, used * 100)}%` }} />
      </div>
      <p className={cn("mt-1 text-xs", book.overLimit ? "font-bold text-danger-strong" : "text-muted-foreground")}>
        {book.overLimit ? `${t("par.over")} · ` : ""}
        {t("par.limit", { amt: fmtMoney(limit) })}
      </p>
    </div>
  );
}

function PartyRow({ book, now, onOpen }: { book: PartyBook; now: number; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const oldest = book.oldestDueAt !== undefined ? daysBetween(book.oldestDueAt, now) : null;
  return (
    <li>
      <button
        type="button"
        data-testid={`party-${book.party.key}`}
        onClick={onOpen}
        className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-surface focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[17px] leading-snug font-bold break-words">{book.party.name}</p>
            <p className="tnum text-sm text-muted-foreground">{book.party.phone || t("par.noPhone")}</p>
          </div>
          <div className="shrink-0 text-right text-[19px] leading-tight">
            <Balance book={book} />
          </div>
        </div>
        <div className="tnum mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-[13.5px] text-muted-foreground">
          <span>
            {t("par.billed")} <b className="font-bold text-body">{fmtMoney(book.billed + book.party.opening)}</b>
          </span>
          <span>
            {t("par.received")} <b className="font-bold text-body">{fmtMoney(book.received)}</b>
          </span>
          <span>{book.lastPaymentAt ? t("par.lastPaid", { when: fmtDate(book.lastPaymentAt, lang) }) : t("par.neverPaid")}</span>
          {oldest !== null && book.outstanding > 0 && (
            <span className={cn(oldest >= 15 && "font-bold text-danger-strong")}>{oldest === 0 ? t("par.oldestToday") : t("par.oldest", { n: oldest })}</span>
          )}
        </div>
        <LimitMeter book={book} />
      </button>
    </li>
  );
}

/** Statement for one party: summary, actions and the ledger with a running balance. */
function PartyDetail({ partyKey, onClose }: { partyKey: string | null; onClose: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const books = useBooks();
  const book = partyKey ? books.byParty.get(partyKey) : undefined;
  const [pay, setPay] = useState(false);
  const [edit, setEdit] = useState(false);
  const [remove, setRemove] = useState<string | null>(null);
  const rows = useMemo(() => (book ? ledgerRows(book, books).reverse() : []), [book, books]);
  const removing = book?.payments.find((p) => p.id === remove);
  const forOrder = (id: string | undefined) => (id ? book?.orders.find((o) => o.id === id)?.no : undefined);
  const detail = (r: LedgerRow) => (
    <>
                          {r.kind === "opening" && <span className="font-semibold">{t("par.opening")}</span>}
                          {r.kind === "order" && (
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">{t("par.slip", { no: slipNo(r.order.no) })}</span>
                              <PayBadge book={r.book} />
                              {r.book.due > 0 && r.book.paid > 0 && <span className="tnum text-xs font-bold text-danger-strong">{t("o.dueLeft", { amt: fmtMoney(r.book.due) })}</span>}
                            </span>
                          )}
                          {r.kind === "payment" && (
                            <span className="flex items-start justify-between gap-2">
                              <span>
                                <span className="font-semibold">{t("par.payVia", { mode: t(`pay.${r.payment.mode}`) })}</span>
                                {forOrder(r.payment.orderId) && (
                                  <span className="text-muted-foreground"> · {t("par.slip", { no: slipNo(forOrder(r.payment.orderId) as number) })}</span>
                                )}
                                {r.payment.ref && <span className="block text-xs text-muted-foreground">{r.payment.ref}</span>}
                              </span>
                              <button
                                type="button"
                                aria-label={t("par.undo")}
                                title={t("par.undo")}
                                onClick={() => setRemove(r.payment.id)}
                                className="-my-1 grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger-strong"
                              >
                                <TrashIcon weight="bold" className="size-4" />
                              </button>
                            </span>
                          )}
    </>
  );

  return (
    <>
      <Modal open={!!book} onOpenChange={(o) => !o && onClose()} title={book?.party.name ?? ""} description={book?.party.phone || undefined} closeLabel={t("par.close")} className="max-w-3xl">
        {book && (
          <div className="flex flex-col gap-4 pb-2">
            <div className="grid grid-cols-3 gap-2">
              <Tile label={t("par.billed")} value={fmtMoney(book.billed + book.party.opening)} testId="pd-billed" />
              <Tile label={t("par.received")} value={fmtMoney(book.received)} testId="pd-received" />
              <Tile label={t("par.toCollect")} value={book.outstanding < 0 ? `-${fmtMoney(-book.outstanding)}` : fmtMoney(book.outstanding)} tone={book.overLimit ? "text-danger-strong" : undefined} testId="pd-balance" />
            </div>
            <LimitMeter book={book} />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setPay(true)} data-testid="record-payment">
                <HandCoinsIcon weight="bold" />
                {t("par.record")}
              </Button>
              <Button variant="outline" onClick={() => setEdit(true)}>
                <PencilSimpleIcon weight="bold" />
                {t("par.edit")}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  downloadCsv(`statement-${book.party.key.replace(/[^a-z0-9]+/g, "-")}.csv`, statementCsv(book, books));
                  toast(t("par.csv"));
                }}
              >
                <DownloadSimpleIcon weight="bold" />
                {t("par.csv")}
              </Button>
            </div>

            <div>
              <h3 className="mb-2 text-base font-bold">{t("par.statement")}</h3>
              <div className="hidden overflow-x-auto rounded-xl border border-border sm:block">
                <table className="w-full text-left text-[14.5px]">
                  <thead className="bg-surface text-sm font-semibold text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">{t("par.colDate")}</th>
                      <th className="px-3 py-2.5 font-semibold">{t("par.colDetail")}</th>
                      <th className="px-3 py-2.5 text-right font-semibold">{t("par.colDebit")}</th>
                      <th className="px-3 py-2.5 text-right font-semibold">{t("par.colCredit")}</th>
                      <th className="px-3 py-2.5 text-right font-semibold">{t("par.colBalance")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border" data-testid="statement">
                    {rows.map((r) => (
                      <tr key={r.kind === "order" ? r.order.id : r.kind === "payment" ? r.payment.id : "opening"} className="align-top">
                        <td className="tnum px-3 py-2.5 whitespace-nowrap text-muted-foreground">
                          {r.kind === "opening" ? "" : fmtDate(r.at, lang)}
                          {r.kind !== "opening" && <span className="block text-xs">{fmtTime(r.at)}</span>}
                        </td>
                        <td className="px-3 py-2.5">
                          {detail(r)}
                        </td>
                        <td className="tnum px-3 py-2.5 text-right">{r.debit ? fmtMoney(r.debit) : ""}</td>
                        <td className="tnum px-3 py-2.5 text-right font-semibold text-info-strong">{r.credit ? fmtMoney(r.credit) : ""}</td>
                        <td className="tnum px-3 py-2.5 text-right font-bold">{fmtMoney(r.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="divide-y divide-border rounded-xl border border-border sm:hidden" data-testid="statement-list">
                {rows.map((r) => (
                  <li key={r.kind === "order" ? r.order.id : r.kind === "payment" ? r.payment.id : "opening"} className="flex items-start justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0 text-[14.5px]">
                      <p className="tnum text-xs text-muted-foreground">{r.kind === "opening" ? "" : `${fmtDate(r.at, lang)} · ${fmtTime(r.at)}`}</p>
                      {detail(r)}
                    </div>
                    <div className="tnum shrink-0 text-right">
                      <p className={cn("text-[15px] font-bold", r.credit ? "text-info-strong" : "")}>{r.credit ? `- ${fmtMoney(r.credit)}` : fmtMoney(r.debit)}</p>
                      <p className="text-xs text-muted-foreground">
                        {t("par.colBalance")} {fmtMoney(r.balance)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
      <PaymentModal book={book} open={pay} onOpenChange={setPay} />
      {book && <PartyModal party={book.party} open={edit} onOpenChange={setEdit} />}
      <ConfirmModal
        open={!!removing}
        onOpenChange={(o) => !o && setRemove(null)}
        title={t("par.undoYes")}
        body={t("par.undoConfirm", { amt: fmtMoney(removing?.amount ?? 0) })}
        yes={t("par.undoYes")}
        no={t("o.keep")}
        onYes={() => {
          if (removing) sync.dispatch({ type: "unpay", id: removing.id, at: Date.now() });
          toast(t("toast.payRemoved"));
        }}
      />
    </>
  );
}

export function PartiesScreen({ now, open, onOpen }: { now: number; open: string | null; onOpen: (key: string | null) => void }) {
  const { t } = useI18n();
  const books = useBooks();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const shown = books.parties.filter(
    (b) => MATCH[filter](b) && (!q || b.party.key.includes(q) || (digits !== "" && b.party.phone.replace(/\D/g, "").includes(digits))),
  );
  const over = books.parties.filter((b) => b.overLimit).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2 md:gap-3">
        <Tile label={t("par.toCollect")} value={fmtMoney(books.outstanding)} testId="pt-outstanding" />
        <Tile label={t("par.dueParties")} value={String(books.partiesWithDues)} tone="text-primary-strong" testId="pt-dues" />
        <Tile label={t("par.overParties")} value={String(over)} tone={over > 0 ? "text-danger-strong" : undefined} testId="pt-over" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <MagnifyingGlassIcon weight="bold" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            data-testid="party-search"
            aria-label={t("par.search")}
            placeholder={t("par.search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={cn(inputClass, "h-11 pl-10")}
          />
        </div>
        <Button onClick={() => setAdding(true)} data-testid="add-party">
          <UserCirclePlusIcon weight="bold" className="size-5" />
          {t("par.add")}
        </Button>
      </div>
      <div role="group" aria-label={t("par.title")} className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          const n = books.parties.filter(MATCH[f.id]).length;
          return (
            <button
              key={f.id}
              type="button"
              data-testid={`pfilter-${f.id}`}
              aria-pressed={active}
              onClick={() => setFilter(f.id)}
              className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold transition-colors", active ? "border-ink bg-ink text-white" : "border-input bg-card text-body hover:bg-surface")}
            >
              {t(f.key)}
              <span className={cn("tnum text-xs font-semibold", active ? "text-white/70" : "text-muted-foreground")}>{n}</span>
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <Card className="grid place-items-center gap-2 px-6 py-12 text-center">
          <PlusIcon weight="duotone" className="size-9 text-muted-foreground" />
          <p className="text-lg font-bold">{t("par.empty")}</p>
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((b) => (
            <PartyRow key={b.party.key} book={b} now={now} onOpen={() => onOpen(b.party.key)} />
          ))}
        </ul>
      )}

      <PartyDetail partyKey={open} onClose={() => onOpen(null)} />
      <PartyModal open={adding} onOpenChange={setAdding} />
    </div>
  );
}
