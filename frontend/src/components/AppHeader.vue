<script setup>
import { computed } from "vue";
import { useMachineStore } from "../stores/machine";
import ConnectionIndicator from "./ConnectionIndicator.vue";
import RunButton from "./RunButton.vue";
import ThemeToggle from "./ThemeToggle.vue";

const store = useMachineStore();

const backendState = computed(() => (store.wsConnected ? "ok" : store.everConnected ? "error" : "pending"));
const opcState = computed(() => {
    if (!store.wsConnected) return "unknown";
    return store.opcConnected ? "ok" : "error";
});
</script>

<template>
    <header class="header">
        <div class="header__inner">
            <div class="brand">
                <span class="brand__logo" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="18" height="18">
                        <path
                            d="M3 16l4-5 3 3 4-6 5 6"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2.2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        />
                    </svg>
                </span>
                <div class="brand__text">
                    <h1>{{ store.machineName ?? "Stroj" }}</h1>
                    <span class="brand__sub">Monitoring a řízení</span>
                </div>
            </div>

            <div class="status" aria-label="Stav spojení">
                <ConnectionIndicator label="Server" :state="backendState" />
                <ConnectionIndicator label="OPC UA" :state="opcState" />
            </div>

            <div class="actions">
                <RunButton />
                <ThemeToggle />
            </div>
        </div>
    </header>
</template>

<style scoped>
.header {
    position: sticky;
    top: 0;
    z-index: 10;
    background: color-mix(in srgb, var(--bg) 78%, transparent);
    backdrop-filter: blur(14px) saturate(140%);
    -webkit-backdrop-filter: blur(14px) saturate(140%);
    border-bottom: 1px solid var(--border);
    transition: background-color var(--t-med) var(--ease);
}

.header__inner {
    max-width: var(--content-max);
    margin: 0 auto;
    padding: var(--space-3) var(--space-5);
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: var(--space-5);
}

.brand {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
}

.brand__logo {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: var(--radius-md);
    color: var(--c-speed);
    background: var(--surface-2);
    border: 1px solid var(--border);
}

.brand__text {
    display: flex;
    flex-direction: column;
    line-height: 1.2;
}

h1 {
    font-size: var(--fs-lg);
}

.brand__sub {
    font-size: var(--fs-xs);
    color: var(--text-muted);
}

.status {
    display: flex;
    gap: var(--space-2);
    flex-wrap: wrap;
}

.actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
}

@media (max-width: 720px) {
    .header__inner {
        grid-template-columns: 1fr auto;
        padding: var(--space-3) var(--space-3);
        gap: var(--space-3);
    }
    .status {
        grid-column: 1 / -1;
        grid-row: 2;
    }
    .brand__sub {
        display: none;
    }
}
</style>
