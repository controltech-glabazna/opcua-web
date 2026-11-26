<script setup>
/**
 * Trend posledních N minut (N z metadat) – PV plná čára, SP přerušovaná.
 *
 * Graf se neřídí reaktivním :option (to by při každém vzorku přepočítávalo
 * celý option a mohlo blikat). Místo toho:
 *   - render(true)  – kompletní option při změně veličiny / motivu
 *   - render(false) – každých 500 ms jen data série + posun časové osy (merge)
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import VChart from "vue-echarts";

import { useMachineStore } from "../stores/machine";
import { useTheme } from "../composables/useTheme";
import { formatNumber, formatShortTime, formatTime, quantityColorVar } from "../utils/format";

use([CanvasRenderer, LineChart, GridComponent, TooltipComponent]);

const REFRESH_MS = 500;

const store = useMachineStore();
const { theme } = useTheme();

const chartRef = ref(null);
const selectedKey = ref(null);
const quantity = computed(
    () => store.quantities.find((q) => q.key === selectedKey.value) ?? store.quantities[0] ?? null
);
const minutes = computed(() => Math.round(store.historyDurationMs / 60000));

// Prázdný výchozí option – skutečný se nastaví v render(true)
const initialOption = { animation: false, series: [] };

function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Hex barva + alfa (0–1) -> #rrggbbaa */
function withAlpha(hex, alpha) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    return hex + Math.round(alpha * 255).toString(16).padStart(2, "0");
}

/** Řád kroku osy pro daný rozptyl dat (1, 2 nebo 5 × 10^n). */
function niceStep(span) {
    const raw = span / 4;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / pow;
    return (n < 1.5 ? 1 : n < 3.5 ? 2 : 5) * pow;
}

function roundTo(value, step, fn) {
    return Number((fn(value / step) * step).toFixed(10));
}

/**
 * Měřítko osy Y podle dat v okně: rezerva 20 %, zaokrouhleno na „hezký“ krok
 * a omezeno rozsahem EURange. Min, max i interval počítáme sami, aby popisky
 * vždy ležely na celých krocích a nepřekrývaly se.
 */
function yScale(q, ...series) {
    const { low, high } = q.range;
    let dMin = Infinity;
    let dMax = -Infinity;
    for (const data of series) {
        for (const [, v] of data) {
            if (v === null || v === undefined) continue;
            if (v < dMin) dMin = v;
            if (v > dMax) dMax = v;
        }
    }
    if (dMin === Infinity) return { min: low, max: high, interval: niceStep(high - low) };

    const span = Math.max(dMax - dMin, (high - low) * 0.04);
    const step = niceStep(span * 1.4);
    return {
        min: Math.max(low, roundTo(dMin - span * 0.2, step, Math.floor)),
        max: Math.min(high, roundTo(dMax + span * 0.2, step, Math.ceil)),
        interval: step
    };
}

/** Data série; při živém spojení se poslední hodnota protáhne do „teď“. */
function seriesData(tag, now) {
    const src = store.history[tag] ?? [];
    const out = src.slice();
    const last = out[out.length - 1];
    if (store.online && last && last[1] !== null && last[0] < now) out.push([now, last[1]]);
    return out;
}

function fullOption(q, now) {
    const color = cssVar(`--c-${q.key.toLowerCase()}`) || cssVar("--accent");
    const muted = cssVar("--text-muted");
    const faint = cssVar("--text-faint");
    const grid = cssVar("--chart-grid");
    const border = cssVar("--border-strong");
    const tooltipBg = cssVar("--surface-raised");
    const text = cssVar("--text");
    // Uvozovky -> apostrofy, font se vkládá i do style="" v HTML tooltipu
    const mono = cssVar("--font-mono").replace(/"/g, "'");
    const sans = cssVar("--font-sans");
    const unit = q.unit?.symbol ?? "";
    const pvData = seriesData(q.pv, now);
    const spData = seriesData(q.sp, now);

    return {
        animation: false,
        textStyle: { fontFamily: sans },
        grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
        tooltip: {
            trigger: "axis",
            backgroundColor: tooltipBg,
            borderColor: border,
            borderWidth: 1,
            padding: [8, 12],
            textStyle: { color: text, fontSize: 12 },
            extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);",
            axisPointer: { type: "line", lineStyle: { color: border, width: 1 } },
            formatter(params) {
                if (!params.length) return "";
                const time = formatTime(params[0].axisValue);
                const rows = params
                    .filter((p) => p.value && p.value[1] !== null && p.value[1] !== undefined)
                    .map(
                        (p) =>
                            `<div style="display:flex;justify-content:space-between;gap:16px;align-items:center">` +
                            `<span>${p.marker}${p.seriesName}</span>` +
                            `<b style="font-family:${mono};font-variant-numeric:tabular-nums">` +
                            `${formatNumber(p.value[1], q.decimals)} ${unit}</b></div>`
                    )
                    .join("");
                return `<div style="color:${muted};margin-bottom:4px">${time}</div>${rows}`;
            }
        },
        xAxis: {
            type: "time",
            min: now - store.historyDurationMs,
            max: now,
            splitNumber: 5,
            axisLine: { lineStyle: { color: border } },
            axisTick: { show: false },
            splitLine: { show: true, lineStyle: { color: grid } },
            axisLabel: { color: faint, fontFamily: mono, fontSize: 11, formatter: (v) => formatShortTime(v), hideOverlap: true }
        },
        yAxis: {
            type: "value",
            ...yScale(q, pvData, spData),
            axisLine: { show: false },
            axisTick: { show: false },
            splitLine: { lineStyle: { color: grid } },
            axisLabel: {
                color: faint,
                fontFamily: mono,
                fontSize: 11,
                formatter: (v) => formatNumber(v, q.decimals)
            }
        },
        series: [
            {
                id: "pv",
                name: "Skutečná (PV)",
                type: "line",
                showSymbol: false,
                symbol: "circle",
                symbolSize: 6,
                connectNulls: false,
                sampling: "lttb",
                lineStyle: { color, width: 2 },
                itemStyle: { color },
                areaStyle: {
                    color: {
                        type: "linear",
                        x: 0,
                        y: 0,
                        x2: 0,
                        y2: 1,
                        colorStops: [
                            { offset: 0, color: withAlpha(color, 0.22) },
                            { offset: 1, color: withAlpha(color, 0) }
                        ]
                    }
                },
                emphasis: { disabled: true },
                data: pvData
            },
            {
                id: "sp",
                name: "Žádaná (SP)",
                type: "line",
                step: "end",
                showSymbol: false,
                symbol: "circle",
                symbolSize: 6,
                connectNulls: false,
                lineStyle: { color, width: 1.5, type: [6, 4], opacity: 0.9 },
                itemStyle: { color },
                emphasis: { disabled: true },
                data: spData
            }
        ]
    };
}

function render(full = false) {
    const chart = chartRef.value;
    const q = quantity.value;
    if (!chart || !q) return;
    const now = Date.now();
    store.trimHistory(now);

    if (full) {
        chart.setOption(fullOption(q, now), { notMerge: true });
    } else {
        const pvData = seriesData(q.pv, now);
        const spData = seriesData(q.sp, now);
        chart.setOption(
            {
                xAxis: { min: now - store.historyDurationMs, max: now },
                yAxis: yScale(q, pvData, spData),
                series: [
                    { id: "pv", data: pvData },
                    { id: "sp", data: spData }
                ]
            },
            { lazyUpdate: true }
        );
    }
}

let timer = null;
onMounted(() => {
    timer = setInterval(() => render(false), REFRESH_MS);
});
onBeforeUnmount(() => clearInterval(timer));

// Změna veličiny, motivu nebo metadat (init zpráva po (znovu)připojení – nová historie)
// -> kompletní překreslení. flush "post": CSS proměnné nového motivu už platí.
watch([quantity, theme, () => store.metadata], () => nextTick(() => render(true)), { flush: "post" });
onMounted(() => nextTick(() => render(true)));
</script>

<template>
    <section class="card trend" :class="{ 'is-stale': !store.online }" :style="{ '--q': quantity ? quantityColorVar(quantity.key) : 'var(--accent)' }">
        <header class="trend__head">
            <div class="trend__title">
                <h2>Trend</h2>
                <span class="trend__sub">posledních {{ minutes }} min</span>
            </div>

            <div class="trend__legend" aria-hidden="true">
                <span class="legend legend--pv">Skutečná (PV)</span>
                <span class="legend legend--sp">Žádaná (SP)</span>
            </div>

            <div class="segmented" role="tablist" aria-label="Veličina v trendu">
                <button
                    v-for="q in store.quantities"
                    :key="q.key"
                    type="button"
                    role="tab"
                    class="segmented__btn"
                    :class="{ 'is-active': quantity && q.key === quantity.key }"
                    :aria-selected="quantity && q.key === quantity.key"
                    :style="{ '--q': quantityColorVar(q.key) }"
                    @click="selectedKey = q.key"
                >
                    <span class="segmented__dot" aria-hidden="true" />
                    {{ q.label }}
                </button>
            </div>
        </header>

        <div class="trend__chart">
            <VChart ref="chartRef" :option="initialOption" autoresize />
        </div>
    </section>
</template>

<style scoped>
.trend {
    padding: var(--space-5);
    display: grid;
    gap: var(--space-4);
}

.trend__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3) var(--space-5);
}

.trend__title {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
}

h2 {
    font-size: var(--fs-sm);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-muted);
}

.trend__sub {
    font-size: var(--fs-xs);
    color: var(--text-faint);
}

.trend__legend {
    display: flex;
    gap: var(--space-4);
    font-size: var(--fs-xs);
    color: var(--text-muted);
}

.legend {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.legend::before {
    content: "";
    width: 18px;
    height: 0;
    border-top: 2px solid var(--q);
}

.legend--sp::before {
    border-top-style: dashed;
}

/* Segmentový přepínač veličin */
.segmented {
    margin-left: auto;
    display: inline-flex;
    padding: 3px;
    gap: 2px;
    border-radius: var(--radius-pill);
    background: var(--surface-2);
    border: 1px solid var(--border);
}

.segmented__btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 14px;
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--text-muted);
    font-size: var(--fs-sm);
    font-weight: 500;
    transition:
        background-color var(--t-fast) var(--ease),
        color var(--t-fast) var(--ease),
        box-shadow var(--t-fast) var(--ease);
}

.segmented__btn:hover {
    color: var(--text);
}

.segmented__btn.is-active {
    background: var(--surface-raised);
    color: var(--text);
    box-shadow: var(--shadow-sm);
}

.segmented__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--q);
    opacity: 0.45;
    transition: opacity var(--t-fast) var(--ease);
}

.segmented__btn.is-active .segmented__dot {
    opacity: 1;
}

.trend__chart {
    height: 340px;
    transition:
        filter var(--t-slow) var(--ease),
        opacity var(--t-slow) var(--ease);
}

.trend.is-stale .trend__chart {
    filter: grayscale(1);
    opacity: 0.55;
}

@media (max-width: 720px) {
    .segmented {
        margin-left: 0;
        width: 100%;
    }
    .segmented__btn {
        flex: 1;
        justify-content: center;
        padding: 6px 8px;
    }
    .trend__chart {
        height: 260px;
    }
}
</style>
