<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useMachineStore } from "../stores/machine";
import { formatNumber, parseNumber } from "../utils/format";

const props = defineProps({
    tag: { type: String, required: true },
    label: { type: String, required: true },
    range: { type: Object, required: true }, // { low, high }
    unit: { type: String, default: "" },
    decimals: { type: Number, default: 1 },
    current: { type: Number, default: undefined }
});

const store = useMachineStore();
const inputId = `sp-${props.tag.replace(/\W/g, "-")}`;

const text = ref("");
const pending = ref(false);
const feedback = ref(null); // { kind: "ok" | "error", text }
let feedbackTimer = null;

/** Validace při psaní: { empty } | { error } | { value } */
const parsed = computed(() => {
    if (text.value.trim() === "") return { empty: true };
    const value = parseNumber(text.value);
    if (Number.isNaN(value)) return { error: "Zadejte číslo." };
    const { low, high } = props.range;
    if (value < low || value > high) {
        return {
            error: `Mimo rozsah ${formatNumber(low, props.decimals)}–${formatNumber(high, props.decimals)} ${props.unit}.`
        };
    }
    return { value };
});

const canSubmit = computed(() => store.online && !pending.value && parsed.value.value !== undefined);

/** Jedna řádka pod polem – priorita: validace > výsledek zápisu > nedostupnost */
const message = computed(() => {
    if (parsed.value.error) return { kind: "warn", text: parsed.value.error };
    if (feedback.value) return feedback.value;
    if (!store.online) return { kind: "muted", text: "Zápis není dostupný – chybí spojení." };
    return null;
});

watch(text, () => {
    if (feedback.value?.kind === "error") clearFeedback();
});

function clearFeedback() {
    clearTimeout(feedbackTimer);
    feedback.value = null;
}

function showFeedback(kind, msg, ms) {
    clearTimeout(feedbackTimer);
    feedback.value = { kind, text: msg };
    feedbackTimer = setTimeout(() => (feedback.value = null), ms);
}

async function submit() {
    if (!canSubmit.value) return;
    pending.value = true;
    clearFeedback();
    const result = await store.write(props.tag, parsed.value.value);
    pending.value = false;
    if (result.ok) {
        text.value = "";
        showFeedback("ok", "✓ Nastaveno", 2500);
    } else {
        showFeedback("error", result.error || "Zápis se nezdařil.", 6000);
    }
}

onBeforeUnmount(() => clearTimeout(feedbackTimer));
</script>

<template>
    <form class="sp-input" novalidate @submit.prevent="submit">
        <label class="visually-hidden" :for="inputId">Nová žádaná hodnota – {{ label }}</label>
        <div class="sp-input__row">
            <div class="sp-input__field" :class="{ 'is-invalid': parsed.error }">
                <input
                    :id="inputId"
                    v-model="text"
                    class="num"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    spellcheck="false"
                    :placeholder="`Nová SP (${formatNumber(current, decimals)})`"
                    :disabled="!store.online"
                    :aria-invalid="!!parsed.error"
                    :aria-describedby="`${inputId}-msg`"
                />
                <span class="sp-input__unit">{{ unit }}</span>
            </div>
            <button type="submit" class="sp-input__btn" :disabled="!canSubmit">
                <span v-if="pending" class="sp-input__spinner" aria-hidden="true" />
                <span>Nastavit</span>
            </button>
        </div>
        <p :id="`${inputId}-msg`" class="sp-input__msg" :class="message && `is-${message.kind}`" aria-live="polite">
            <Transition name="fade" mode="out-in">
                <span v-if="message" :key="message.text">{{ message.text }}</span>
            </Transition>
        </p>
    </form>
</template>

<style scoped>
.sp-input {
    display: grid;
    gap: var(--space-1);
    margin-top: auto;
}

.sp-input__row {
    display: flex;
    gap: var(--space-2);
}

.sp-input__field {
    position: relative;
    flex: 1;
    min-width: 0;
}

input {
    width: 100%;
    height: 42px;
    padding: 0 48px 0 var(--space-3);
    border-radius: var(--radius-md);
    border: 1px solid var(--border-strong);
    background: var(--input-bg);
    font-size: var(--fs-md);
    transition:
        border-color var(--t-fast) var(--ease),
        box-shadow var(--t-fast) var(--ease),
        background-color var(--t-med) var(--ease);
}

input::placeholder {
    color: var(--text-faint);
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
}

input:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--q) 50%, var(--border-strong));
}

input:focus {
    outline: none;
    border-color: var(--q);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--q) 22%, transparent);
}

input:disabled {
    opacity: 0.5;
}

.is-invalid input,
.is-invalid input:focus {
    border-color: var(--warn);
    box-shadow: 0 0 0 3px var(--warn-soft);
}

.sp-input__unit {
    position: absolute;
    right: var(--space-3);
    top: 50%;
    transform: translateY(-50%);
    font-size: var(--fs-sm);
    color: var(--text-faint);
    pointer-events: none;
}

.sp-input__btn {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    height: 42px;
    padding: 0 var(--space-4);
    border-radius: var(--radius-md);
    border: 1px solid transparent;
    background: var(--q);
    color: #fff;
    font-weight: 600;
    font-size: var(--fs-sm);
    transition:
        filter var(--t-fast) var(--ease),
        transform var(--t-fast) var(--ease),
        opacity var(--t-med) var(--ease),
        background-color var(--t-med) var(--ease);
}

:root[data-theme="dark"] .sp-input__btn {
    color: #0a0f1c;
}

.sp-input__btn:not(:disabled):hover {
    filter: brightness(1.08);
}

.sp-input__btn:not(:disabled):active {
    transform: scale(0.97);
}

.sp-input__btn:disabled {
    background: var(--surface-2);
    border-color: var(--border);
    color: var(--text-faint);
}

.sp-input__spinner {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px solid currentColor;
    border-right-color: transparent;
    animation: spin 0.7s linear infinite;
}

.sp-input__msg {
    min-height: 1.25rem;
    margin: 0;
    font-size: var(--fs-xs);
    color: var(--text-muted);
}

.sp-input__msg.is-ok {
    color: var(--ok);
    font-weight: 600;
}
.sp-input__msg.is-error {
    color: var(--err);
}
.sp-input__msg.is-warn {
    color: var(--warn);
}
.sp-input__msg.is-muted {
    color: var(--text-faint);
}

.fade-enter-active,
.fade-leave-active {
    transition: opacity var(--t-fast) var(--ease);
}
.fade-enter-from,
.fade-leave-to {
    opacity: 0;
}

@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}
</style>
