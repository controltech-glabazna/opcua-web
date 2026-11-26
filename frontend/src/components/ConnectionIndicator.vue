<script setup>
import { computed } from "vue";

const props = defineProps({
    label: { type: String, required: true },
    /** ok | error | pending | unknown */
    state: { type: String, required: true }
});

const TEXT = {
    ok: "připojeno",
    error: "odpojeno",
    pending: "připojuji…",
    unknown: "neznámý stav"
};
const text = computed(() => TEXT[props.state] ?? props.state);
</script>

<template>
    <span class="indicator" :class="`is-${state}`" :title="`${label}: ${text}`">
        <span class="indicator__dot" aria-hidden="true" />
        <span class="indicator__label">{{ label }}</span>
        <span class="indicator__state">{{ text }}</span>
    </span>
</template>

<style scoped>
.indicator {
    --c: var(--idle);
    --soft: var(--idle-soft);
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: 5px 12px 5px 10px;
    border-radius: var(--radius-pill);
    background: var(--soft);
    border: 1px solid color-mix(in srgb, var(--c) 25%, transparent);
    font-size: var(--fs-xs);
    white-space: nowrap;
    transition:
        background-color var(--t-med) var(--ease),
        border-color var(--t-med) var(--ease);
}

.is-ok {
    --c: var(--ok);
    --soft: var(--ok-soft);
}
.is-error {
    --c: var(--err);
    --soft: var(--err-soft);
}
.is-pending {
    --c: var(--warn);
    --soft: var(--warn-soft);
}

.indicator__dot {
    position: relative;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--c);
    transition: background-color var(--t-med) var(--ease);
}

.is-ok .indicator__dot::after {
    content: "";
    position: absolute;
    inset: -3px;
    border-radius: 50%;
    border: 2px solid var(--c);
    opacity: 0;
    animation: pulse 2.4s var(--ease) infinite;
}

.is-error .indicator__dot,
.is-pending .indicator__dot {
    animation: blink 1.2s ease-in-out infinite;
}

.indicator__label {
    font-weight: 600;
    color: var(--text);
}

.indicator__state {
    color: var(--text-muted);
}

@keyframes pulse {
    0% {
        transform: scale(0.6);
        opacity: 0.7;
    }
    70%,
    100% {
        transform: scale(1.5);
        opacity: 0;
    }
}

@keyframes blink {
    50% {
        opacity: 0.35;
    }
}
</style>
