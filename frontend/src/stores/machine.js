/**
 * Store stroje – metadata, aktuální hodnoty, historie, stav spojení.
 * Plní ho výhradně WebSocket modul (services/socket.js).
 *
 * Historie je záměrně NEreaktivní (stovky vzorků × 7 tagů, update každých
 * 500 ms) – graf si ji čte sám a o změně se dozví přes historyRevision.
 */
import { defineStore } from "pinia";
import { computed, markRaw, ref, shallowRef } from "vue";
import { writeTag } from "../services/api";

const DEFAULT_HISTORY_MS = 5 * 60 * 1000;

export const useMachineStore = defineStore("machine", () => {
    // --- Stav spojení -------------------------------------------------------
    const wsConnected = ref(false);
    const opcConnected = ref(false);
    const everConnected = ref(false);

    // --- Data ---------------------------------------------------------------
    const metadata = shallowRef(null);
    const current = ref({}); // tag -> { value, timestamp, status }
    const history = markRaw({}); // tag -> [[ts, value|null], ...]
    const historyRevision = ref(0);
    const historyDurationMs = ref(DEFAULT_HISTORY_MS);

    // --- Odvozené -----------------------------------------------------------
    /** Data jsou živá a zápisy povolené jen při obou spojeních. */
    const online = computed(() => wsConnected.value && opcConnected.value);
    const quantities = computed(() => metadata.value?.quantities ?? []);
    const runningTag = computed(() => metadata.value?.running ?? null);
    const running = computed(() => (runningTag.value ? current.value[runningTag.value]?.value === true : false));
    const machineName = computed(() => metadata.value?.machine?.displayName ?? metadata.value?.machine?.name ?? null);

    function tagMeta(tag) {
        return metadata.value?.tags?.[tag] ?? null;
    }

    function valueOf(tag) {
        return current.value[tag]?.value;
    }

    // --- Aplikace zpráv ze serveru -----------------------------------------
    function applyInit(msg) {
        everConnected.value = true;
        opcConnected.value = !!msg.connection?.opcConnected;
        if (msg.metadata) {
            metadata.value = Object.freeze(msg.metadata);
            historyDurationMs.value = msg.metadata.historyDurationMs || DEFAULT_HISTORY_MS;
        }
        current.value = { ...(msg.current ?? {}) };

        for (const key of Object.keys(history)) delete history[key];
        for (const [tag, samples] of Object.entries(msg.history ?? {})) {
            history[tag] = samples.slice();
        }
        historyRevision.value++;
    }

    function applyUpdate({ tag, value, timestamp, status }) {
        current.value[tag] = { value, timestamp, status };
        const arr = history[tag] || (history[tag] = []);
        arr.push([timestamp, value]);
        trimSamples(arr, Date.now() - historyDurationMs.value);
        historyRevision.value++;
    }

    function setOpcConnected(value) {
        opcConnected.value = !!value;
    }

    function setWsConnected(value) {
        wsConnected.value = !!value;
    }

    /** Ořízne historii všech tagů na okno (volá graf při každém překreslení). */
    function trimHistory(now = Date.now()) {
        const cutoff = now - historyDurationMs.value;
        for (const arr of Object.values(history)) trimSamples(arr, cutoff);
    }

    // --- Zápis --------------------------------------------------------------
    async function write(tag, value) {
        if (!online.value) {
            return { ok: false, error: "Zápis není možný – není spojení se strojem." };
        }
        return writeTag(tag, value);
    }

    return {
        wsConnected,
        opcConnected,
        everConnected,
        metadata,
        current,
        history,
        historyRevision,
        historyDurationMs,
        online,
        quantities,
        runningTag,
        running,
        machineName,
        tagMeta,
        valueOf,
        applyInit,
        applyUpdate,
        setOpcConnected,
        setWsConnected,
        trimHistory,
        write
    };
});

/**
 * Odstraní vzorky starší než cutoff. Poslední vzorek před oknem se ponechá
 * posunutý na začátek okna, aby hodnota, která se dlouho nemění, nezmizela.
 */
function trimSamples(arr, cutoff) {
    let i = 0;
    while (i < arr.length && arr[i][0] < cutoff) i++;
    if (i === 0) return;
    const carry = arr[i - 1];
    if (i < arr.length && arr[i][0] === cutoff) {
        arr.splice(0, i);
    } else {
        arr.splice(0, i, [cutoff, carry[1]]);
    }
}
