/**
 * Code 128 barcodes, drawn by the app for shop labels (custom item codes and IMEIs).
 * Code 128 is what phone boxes use and every scanner gun reads it. Code set C packs two
 * digits per symbol, so long digit runs (IMEIs) stay short enough for a 50 mm label.
 */

/** Bar/space widths for symbol values 0–106 (106 = stop, which has a 7th element). */
const PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const CODE_C = 99;
const CODE_B = 100;
const START_B = 104;
const START_C = 105;
const STOP = 106;

const isDigit = (ch: string) => ch >= "0" && ch <= "9";

/** Symbol values for `text` (start … data … checksum, without the stop symbol). */
export function code128Values(text: string): number[] {
  if (!text) throw new Error("Nothing to encode");
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (c < 32 || c > 126) throw new Error(`Can't put "${ch}" in a barcode`);
  }

  const values: number[] = [];
  let set: "B" | "C" | null = null;
  const switchToB = () => {
    if (set !== "B") values.push(set === null ? START_B : CODE_B);
    set = "B";
  };
  const switchToC = () => {
    if (set !== "C") values.push(set === null ? START_C : CODE_C);
    set = "C";
  };

  let i = 0;
  while (i < text.length) {
    let run = 0;
    while (i + run < text.length && isDigit(text[i + run])) run++;
    const atStart = i === 0;
    const reachesEnd = i + run === text.length;
    // Switching sets costs a symbol, so set C only pays off for longer runs mid-text.
    const worthC =
      (run >= 4 && (atStart || reachesEnd || run >= 6)) || (atStart && reachesEnd && run >= 2 && run % 2 === 0);

    if (worthC) {
      if (run % 2 === 1) {
        switchToB();
        values.push(text.charCodeAt(i) - 32);
        i++;
        run--;
      }
      switchToC();
      for (let k = 0; k < run; k += 2) values.push(Number(text.slice(i + k, i + k + 2)));
      i += run;
    } else {
      switchToB();
      values.push(text.charCodeAt(i) - 32);
      i++;
    }
  }

  const sum = values.reduce((s, v, idx) => s + v * (idx === 0 ? 1 : idx), 0);
  values.push(sum % 103);
  return values;
}

export interface Code128 {
  /** Alternating bar/space widths in modules, starting with a bar. */
  widths: number[];
  /** Total width in modules, without quiet zones. */
  modules: number;
}

export function encodeCode128(text: string): Code128 {
  const widths = [...code128Values(text), STOP].flatMap((v) => [...PATTERNS[v]].map(Number));
  return { widths, modules: widths.reduce((s, w) => s + w, 0) };
}

/** Quiet zone each side, in modules. Scanners need this blank margin to find the code. */
export const QUIET_ZONE = 10;

/**
 * Bar width for a label: the widest that fits, picked from multiples of a 203-dpi
 * thermal printer dot (0.125 mm) so bars print with even edges.
 */
export function moduleWidthMm(modules: number, maxWidthMm: number): number {
  const total = modules + QUIET_ZONE * 2;
  for (const w of [0.375, 0.33, 0.25, 0.2]) {
    if (total * w <= maxWidthMm) return w;
  }
  return maxWidthMm / total;
}

// ─── Item codes ────────────────────────────────────────────────────────────

/** What a scanner gun or a person typed, made comparable: no spaces, upper case. */
export function normalizeCode(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

const CUSTOM_PREFIX = "IC";
const CUSTOM_RE = /^IC\d{6,}$/;

/**
 * Shop-made codes: "IC" + a 6-digit number. Real product barcodes are digits only and IMEIs
 * are 15 digits, so these never clash with either.
 */
export function isCustomCode(code: string): boolean {
  return CUSTOM_RE.test(code);
}

export function nextCustomCode(lastCode: string | null | undefined): string {
  const last = lastCode && isCustomCode(lastCode) ? Number(lastCode.slice(CUSTOM_PREFIX.length)) : 0;
  return `${CUSTOM_PREFIX}${String(last + 1).padStart(6, "0")}`;
}
