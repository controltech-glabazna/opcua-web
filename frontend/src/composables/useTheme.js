import { ref, watch } from "vue";

const STORAGE_KEY = "theme";

const theme = ref(document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark");

watch(theme, (value) => {
    document.documentElement.setAttribute("data-theme", value);
    try {
        localStorage.setItem(STORAGE_KEY, value);
    } catch {
        /* localStorage nedostupný (privátní režim) – volba platí jen do obnovení */
    }
});

export function useTheme() {
    const toggle = () => {
        theme.value = theme.value === "dark" ? "light" : "dark";
    };
    return { theme, toggle };
}
