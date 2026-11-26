const formatters = new Map();

function numberFormat(decimals) {
    let nf = formatters.get(decimals);
    if (!nf) {
        nf = new Intl.NumberFormat("cs-CZ", {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        });
        formatters.set(decimals, nf);
    }
    return nf;
}

/** Číslo v české notaci s pevným počtem desetinných míst; chybějící hodnota = „—“. */
export function formatNumber(value, decimals = 1) {
    if (typeof value !== "number" || !Number.isFinite(value)) return "—";
    const text = numberFormat(decimals).format(value);
    // „-0,0“ -> „0,0“
    return /^-0(,0*)?$/.test(text) ? text.slice(1) : text;
}

const timeFormat = new Intl.DateTimeFormat("cs-CZ", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const shortTimeFormat = new Intl.DateTimeFormat("cs-CZ", { hour: "2-digit", minute: "2-digit" });

export function formatTime(ts) {
    return timeFormat.format(ts);
}

export function formatShortTime(ts) {
    return shortTimeFormat.format(ts);
}

/** Převod textu z inputu na číslo – akceptuje desetinnou čárku i tečku. */
export function parseNumber(text) {
    const t = String(text).trim().replace(/\s/g, "").replace(",", ".");
    if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
    return Number(t);
}

/** CSS barva veličiny podle klíče (Temperature -> --c-temperature). */
export function quantityColorVar(key) {
    return `var(--c-${String(key).toLowerCase()}, var(--accent))`;
}
