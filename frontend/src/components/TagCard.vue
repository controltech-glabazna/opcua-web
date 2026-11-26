<script setup>
import { computed } from "vue";
import { useMachineStore } from "../stores/machine";
import { formatNumber, quantityColorVar } from "../utils/format";
import RangeBar from "./RangeBar.vue";
import SetpointInput from "./SetpointInput.vue";

const props = defineProps({
    /** Položka metadata.quantities ze serveru */
    quantity: { type: Object, required: true }
});

const store = useMachineStore();

const pv = computed(() => store.valueOf(props.quantity.pv));
const sp = computed(() => store.valueOf(props.quantity.sp));
const unit = computed(() => props.quantity.unit?.symbol ?? "");
const range = computed(() => props.quantity.range ?? store.tagMeta(props.quantity.sp)?.range);
const pvStatus = computed(() => store.current[props.quantity.pv]?.status);
const badQuality = computed(() => pvStatus.value && pvStatus.value !== "Good");
</script>

<template>
    <article class="card tag-card" :class="{ 'is-stale': !store.online }" :style="{ '--q': quantityColorVar(quantity.key) }">
        <header class="tag-card__head">
            <span class="tag-card__swatch" aria-hidden="true" />
            <h2>{{ quantity.label }}</h2>
            <span v-if="badQuality" class="tag-card__quality" :title="`Kvalita hodnoty: ${pvStatus}`">{{ pvStatus }}</span>
        </header>

        <div class="pv" :aria-label="`${quantity.label}: ${formatNumber(pv, quantity.decimals)} ${unit}`">
            <span class="pv__value num">{{ formatNumber(pv, quantity.decimals) }}</span>
            <span class="pv__unit">{{ unit }}</span>
        </div>

        <div class="sp">
            <span class="sp__label">Žádaná hodnota</span>
            <span class="sp__value num">{{ formatNumber(sp, quantity.decimals) }} {{ unit }}</span>
        </div>

        <RangeBar
            v-if="range"
            :low="range.low"
            :high="range.high"
            :pv="pv"
            :sp="sp"
            :unit="unit"
            :decimals="quantity.decimals"
        />

        <SetpointInput
            v-if="range"
            :tag="quantity.sp"
            :label="quantity.label"
            :range="range"
            :unit="unit"
            :decimals="quantity.decimals"
            :current="sp"
        />
    </article>
</template>

<style scoped>
.tag-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5);
    overflow: hidden;
}

/* Jemný barevný proužek veličiny nahoře */
.tag-card::before {
    content: "";
    position: absolute;
    inset: 0 0 auto 0;
    height: 3px;
    background: linear-gradient(90deg, var(--q), color-mix(in srgb, var(--q) 10%, transparent));
    opacity: 0.85;
    transition: opacity var(--t-med) var(--ease);
}

.tag-card:hover {
    box-shadow: var(--shadow-lg);
}

.tag-card__head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
}

.tag-card__swatch {
    width: 10px;
    height: 10px;
    border-radius: 3px;
    background: var(--q);
}

h2 {
    font-size: var(--fs-sm);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-muted);
}

.tag-card__quality {
    margin-left: auto;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    font-size: var(--fs-xs);
    background: var(--warn-soft);
    color: var(--warn);
}

.pv {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    line-height: 1;
}

.pv__value {
    font-size: var(--fs-pv);
    font-weight: 600;
    letter-spacing: -0.03em;
    color: var(--text);
    transition: color var(--t-slow) var(--ease);
}

.pv__unit {
    font-size: var(--fs-lg);
    font-weight: 500;
    color: var(--text-muted);
}

.sp {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-sm);
    background: var(--surface-2);
    font-size: var(--fs-sm);
}

.sp__label {
    color: var(--text-muted);
}

.sp__value {
    font-weight: 500;
}

/* Výpadek spojení – hodnoty zešednou */
.tag-card.is-stale::before {
    opacity: 0.2;
}
.tag-card.is-stale .pv__value,
.tag-card.is-stale .sp__value {
    color: var(--text-faint);
}
.tag-card.is-stale :deep(.range) {
    filter: grayscale(1);
    opacity: 0.5;
}
</style>
