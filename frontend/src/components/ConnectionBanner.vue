<script setup>
import { computed } from "vue";
import { useMachineStore } from "../stores/machine";

const store = useMachineStore();

/** Banner jen při ztrátě spojení (ne při úplně prvním načítání stránky). */
const detail = computed(() => {
    if (!store.everConnected) return null;
    if (!store.wsConnected) return "Server aplikace je nedostupný. Hodnoty nejsou aktuální a zápisy jsou zakázané.";
    if (!store.opcConnected) return "OPC UA server stroje je nedostupný. Hodnoty nejsou aktuální a zápisy jsou zakázané.";
    return null;
});
</script>

<template>
    <Transition name="banner">
        <div v-if="detail" class="banner" role="alert" aria-live="assertive">
            <span class="banner__spinner" aria-hidden="true" />
            <div>
                <strong>Spojení ztraceno – obnovuji…</strong>
                <span class="banner__detail">{{ detail }}</span>
            </div>
        </div>
    </Transition>
</template>

<style scoped>
.banner {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--err-soft);
    border: 1px solid color-mix(in srgb, var(--err) 35%, transparent);
    color: var(--text);
}

.banner strong {
    display: block;
    color: var(--err);
    font-weight: 600;
}

.banner__detail {
    font-size: var(--fs-sm);
    color: var(--text-muted);
}

.banner__spinner {
    flex: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid color-mix(in srgb, var(--err) 30%, transparent);
    border-top-color: var(--err);
    animation: spin 0.9s linear infinite;
}

@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}

.banner-enter-active,
.banner-leave-active {
    transition:
        opacity var(--t-med) var(--ease),
        transform var(--t-med) var(--ease);
}
.banner-enter-from,
.banner-leave-to {
    opacity: 0;
    transform: translateY(-6px);
}
</style>
