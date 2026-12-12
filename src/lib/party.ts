/** Parties are matched by a normalised key, so "patil  builders" and "Patil Builders" are one ledger. */
export const partyKey = (name: string) => name.replace(/\s+/g, " ").trim().toLowerCase();

export const cleanName = (raw: unknown) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 60);

/** Phone numbers are kept as typed but limited to digits, +, spaces and dashes. */
export const cleanPhone = (raw: unknown) => String(raw ?? "").replace(/[^\d+\- ]/g, "").trim().slice(0, 16);
