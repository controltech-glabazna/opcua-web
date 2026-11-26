<script setup>
import { useTheme } from "../composables/useTheme";

const { theme, toggle } = useTheme();
</script>

<template>
    <button
        type="button"
        class="theme-toggle"
        :title="theme === 'dark' ? 'Přepnout na světlý motiv' : 'Přepnout na tmavý motiv'"
        :aria-label="theme === 'dark' ? 'Přepnout na světlý motiv' : 'Přepnout na tmavý motiv'"
        @click="toggle"
    >
        <Transition name="swap" mode="out-in">
            <!-- V tmavém motivu ukazujeme slunce (= přepni na světlý) -->
            <svg v-if="theme === 'dark'" key="sun" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2" />
                <g stroke="currentColor" stroke-width="2" stroke-linecap="round">
                    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
                </g>
            </svg>
            <svg v-else key="moon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                    d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linejoin="round"
                />
            </svg>
        </Transition>
    </button>
</template>

<style scoped>
.theme-toggle {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--text-muted);
    transition:
        color var(--t-fast) var(--ease),
        border-color var(--t-fast) var(--ease),
        background-color var(--t-med) var(--ease);
}

.theme-toggle:hover {
    color: var(--text);
    border-color: var(--border-strong);
}

.swap-enter-active,
.swap-leave-active {
    transition:
        opacity var(--t-fast) var(--ease),
        transform var(--t-med) var(--ease);
}
.swap-enter-from {
    opacity: 0;
    transform: rotate(-60deg) scale(0.7);
}
.swap-leave-to {
    opacity: 0;
    transform: rotate(60deg) scale(0.7);
}
</style>
