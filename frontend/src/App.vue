<script setup>
import { useMachineStore } from "./stores/machine";
import AppHeader from "./components/AppHeader.vue";
import ConnectionBanner from "./components/ConnectionBanner.vue";
import TagCard from "./components/TagCard.vue";
import TrendChart from "./components/TrendChart.vue";

const store = useMachineStore();
</script>

<template>
    <AppHeader />
    <main class="layout">
        <ConnectionBanner />

        <template v-if="store.quantities.length">
            <section class="cards" aria-label="Veličiny stroje">
                <TagCard v-for="q in store.quantities" :key="q.key" :quantity="q" />
            </section>
            <TrendChart />
        </template>

        <section v-else class="card placeholder" aria-live="polite">
            <span class="placeholder__spinner" aria-hidden="true" />
            <p>{{ store.wsConnected ? "Čekám na spojení se strojem…" : "Připojuji se k serveru…" }}</p>
        </section>
    </main>
</template>

<style scoped>
.layout {
    max-width: var(--content-max);
    margin: 0 auto;
    padding: var(--space-5) var(--space-5) var(--space-7);
    display: grid;
    gap: var(--space-5);
}

.cards {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-5);
}

@media (max-width: 960px) {
    .cards {
        grid-template-columns: minmax(0, 1fr);
    }
}

@media (max-width: 600px) {
    .layout {
        padding: var(--space-4) var(--space-3) var(--space-6);
        gap: var(--space-4);
    }
    .cards {
        gap: var(--space-4);
    }
}

.placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    min-height: 240px;
    color: var(--text-muted);
}

.placeholder__spinner {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid var(--border-strong);
    border-top-color: var(--accent);
    animation: spin 0.9s linear infinite;
}

@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}
</style>
