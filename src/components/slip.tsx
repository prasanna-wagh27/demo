import { fmtQty, fmtTime, slipNo } from "@/lib/format";
import { UNIT_KEYS } from "@/lib/i18n";
import type { Order } from "@/lib/store";
import { DICTIONARIES, type Key, type Lang } from "@/lib/translations";

/**
 * 80mm thermal gate slip, in ONE language: the one the screen is showing (Marathi by default on the
 * Godown screen, English when toggled). Each material appears once, so the paper stays short and clear.
 */
export function Slip({
  order,
  store,
  lang,
  printedAt,
  copyNo,
}: {
  order: Order;
  store: { en: string; mr: string };
  lang: Lang;
  printedAt: number;
  copyNo: number;
}) {
  const d = DICTIONARIES[lang];
  const t = (k: Key) => d[k];
  const centre = { textAlign: "center", wordBreak: "break-word" } as const;
  return (
    <div className="slip-paper" data-testid="slip" lang={lang === "mr" ? "mr" : "en-IN"}>
      <p style={{ ...centre, fontWeight: 700, fontSize: "1.1em" }}>{store[lang]}</p>
      <p style={centre}>{t("slip.title")}</p>
      {copyNo > 1 && (
        <p style={{ ...centre, fontWeight: 700, border: "1px solid #000", marginTop: "1.5mm" }}>
          {t("slip.copy")} {copyNo} · {t("slip.duplicate")}
        </p>
      )}
      <hr />
      <div className="slip-row">
        <span>{t("slip.no")}</span>
        <span>{slipNo(order.no)}</span>
      </div>
      <div className="slip-row">
        <span>{t("slip.time")}</span>
        <span>{fmtTime(printedAt)}</span>
      </div>
      <div className="slip-row">
        <span>{t("slip.party")}</span>
        <span>{order.party}</span>
      </div>
      <div className="slip-row">
        <span>{t("slip.vehicle")}</span>
        <span data-testid="slip-vehicle">{order.vehicle || "________"}</span>
      </div>
      <hr />
      {/* One block per approved line, same slip and vehicle for all. */}
      {order.items.map((it, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static list
        <div key={i} data-testid="slip-item" style={{ marginTop: i ? "1.5mm" : 0 }}>
          <div className="slip-row" style={{ fontSize: "1.15em" }}>
            <span style={{ fontWeight: 700 }}>
              {order.items.length > 1 ? `${i + 1}. ` : ""}
              {d[`mat.${it.material}`]}
            </span>
            <span>
              {fmtQty(it.qty)} {d[UNIT_KEYS[it.unit][it.qty === 1 ? 0 : 1]]}
            </span>
          </div>
        </div>
      ))}
      {order.items.length > 1 && (
        <>
          <hr />
          <div className="slip-row">
            <span>{t("slip.itemsTotal")}</span>
            <span>{order.items.length}</span>
          </div>
        </>
      )}
      <hr />
      <div className="slip-approved-box">{t("slip.only")}</div>
      <div className="slip-row" style={{ marginTop: "3mm" }}>
        <span>
          {t("slip.approvedAt")} ✓ {fmtTime(order.approvedAt)}
        </span>
      </div>
      <div className="slip-row" style={{ marginTop: "4mm" }}>
        <span>{t("slip.sign")}</span>
        <span style={{ flex: 1, borderBottom: "1px solid #000", minWidth: "28mm" }}>&nbsp;</span>
      </div>
    </div>
  );
}
