<script setup>
import { computed, ref } from "vue";
import { useMachineStore } from "../stores/machine";

const store = useMachineStore();
const pending = ref(false);
const error = ref(null);
let errorTimer = null;

const known = computed(() => typeof store.valueOf(store.runningTag) === "boolean");
const disabled = computed(() => !store.online || !known.value || pending.value);
const stateText = computed(() => (!known.value ? "Neznámý stav" : store.running ? "Běží" : "Zastaveno"));
const actionText = computed(() => (store.running ? "Stop" : "Start"));

async function toggle() {
    if (disabled.value) return;
    pending.value = true;
    error.value = null;
    clearTimeout(errorTimer);
    const result = await store.write(store.runningTag, !store.running);
    pending.value = false;
    if (!result.ok) {
        error.value = result.error;
        errorTimer = setTimeout(() => (error.value = null), 5000);
    }
}
</script>

<template>
    <div class="run">
        <button
            type="button"
            class="run__btn"
            :class="{ 'is-running': known && store.running, 'is-stopped': known && !store.running, 'is-stale': !store.online }"
            :disabled="disabled"
            :aria-pressed="store.running"
            :title="store.online ? `${stateText} – kliknutím ${store.running ? 'zastavit' : 'spustit'}` : 'Nedostupné – není spojení'"
            @click="toggle"
        >
            <span class="run__state">
                <span class="run__dot" aria-hidden="true" />
                {{ stateText }}
            </span>
            <span class="run__action">
                <svg v-if="store.running" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                    <rect x="3" y="3" width="10" height="10" rx="2" fill="currentColor" />
                </svg>
                <svg v-else viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                    <path d="M4.5 2.8v10.4a.6.6 0 0 0 .9.5l8.3-5.2a.6.6 0 0 0 0-1L5.4 2.3a.6.6 0 0 0-.9.5z" fill="currentColor" />
                </svg>
                {{ pending ? "…" : actionText }}
            </span>
        </button>
        <Transition name="pop">
            <p v-if="error" class="run__error" role="alert">{{ error }}</p>
        </Transition>
    </div>
</template>

<style scoped>
.run {
    position: relative;
}

.run__btn {
    --c: var(--idle);
    --soft: var(--idle-soft);
    display: inline-flex;
    align-items: stretch;
    padding: 0;
    border-radius: var(--radius-pill);
    border: 1px solid color-mix(in srgb, var(--c) 40%, transparent);
    background: var(--soft);
    overflow: hidden;
    font-size: var(--fs-sm);
    font-weight: 600;
    transition:
        background-color var(--t-med) var(--ease),
        border-color var(--t-med) var(--ease),
        transform var(--t-fast) var(--ease),
        opacity var(--t-med) var(--ease);
}

.run__btn.is-running {
    --c: var(--ok);
    --soft: var(--ok-soft);
}

.run__btn:not(:disabled):hover {
    border-color: var(--c);
}

.run__btn:not(:disabled):active {
    transform: scale(0.97);
}

.run__btn:disabled {
    opacity: 0.55;
}

.run__state {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: 7px 12px 7px 12px;
    color: var(--c);
}

.run__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--c);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 25%, transparent);
}

.run__action {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    min-width: 72px;
    justify-content: center;
    background: var(--c);
    color: var(--surface);
    transition: background-color var(--t-med) var(--ease);
}

.run__btn.is-running .run__action {
    background: var(--err);
}

.run__btn.is-stopped .run__action {
    background: var(--ok);
}

.run__error {
    position: absolute;
    right: 0;
    top: calc(100% + 8px);
    width: max-content;
    max-width: 280px;
    margin: 0;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-sm);
    background: var(--surface-raised);
    border: 1px solid color-mix(in srgb, var(--err) 40%, transparent);
    color: var(--err);
    font-size: var(--fs-xs);
    box-shadow: var(--shadow-lg);
}

.pop-enter-active,
.pop-leave-active {
    transition:
        opacity var(--t-med) var(--ease),
        transform var(--t-med) var(--ease);
}
.pop-enter-from,
.pop-leave-to {
    opacity: 0;
    transform: translateY(-4px);
}

@media (max-width: 420px) {
    .run__state {
        display: none;
    }
}
</style>
