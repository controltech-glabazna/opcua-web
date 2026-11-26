<script setup>
import { computed } from "vue";
import { formatNumber } from "../utils/format";

const props = defineProps({
    low: { type: Number, required: true },
    high: { type: Number, required: true },
    pv: { type: Number, default: undefined },
    sp: { type: Number, default: undefined },
    unit: { type: String, default: "" },
    decimals: { type: Number, default: 1 }
});

function percent(v) {
    if (typeof v !== "number" || !Number.isFinite(v) || props.high === props.low) return null;
    return Math.min(100, Math.max(0, ((v - props.low) / (props.high - props.low)) * 100));
}

const pvPct = computed(() => percent(props.pv));
const spPct = computed(() => percent(props.sp));
const scaleDecimals = computed(() => (Number.isInteger(props.low) && Number.isInteger(props.high) ? 0 : props.decimals));
</script>

<template>
    <div class="range">
        <div
            class="range__track"
            role="meter"
            :aria-valuemin="low"
            :aria-valuemax="high"
            :aria-valuenow="pv"
            aria-label="Pozice hodnoty v rozsahu"
        >
            <div class="range__fill" :style="{ width: `${pvPct ?? 0}%` }" />
            <div
                v-if="spPct !== null"
                class="range__sp"
                :style="{ left: `${spPct}%` }"
                :title="`Žádaná hodnota ${formatNumber(sp, decimals)} ${unit}`"
            />
        </div>
        <div class="range__scale num">
            <span>{{ formatNumber(low, scaleDecimals) }}</span>
            <span>{{ formatNumber(high, scaleDecimals) }} {{ unit }}</span>
        </div>
    </div>
</template>

<style scoped>
.range {
    display: grid;
    gap: 6px;
    transition:
        filter var(--t-slow) var(--ease),
        opacity var(--t-slow) var(--ease);
}

.range__track {
    position: relative;
    height: 8px;
    border-radius: var(--radius-pill);
    background: var(--track);
}

.range__fill {
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, color-mix(in srgb, var(--q) 55%, transparent), var(--q));
    transition: width var(--t-slow) var(--ease);
}

/* Značka SP – svislá ryska přes lištu */
.range__sp {
    position: absolute;
    top: -5px;
    bottom: -5px;
    width: 3px;
    margin-left: -1.5px;
    border-radius: 2px;
    background: var(--text);
    box-shadow: 0 0 0 2px var(--surface);
    transition: left var(--t-slow) var(--ease);
}

.range__scale {
    display: flex;
    justify-content: space-between;
    font-size: var(--fs-xs);
    color: var(--text-faint);
}
</style>
