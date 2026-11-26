import { createApp } from "vue";
import { createPinia } from "pinia";

import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";

import "./styles/tokens.css";
import "./styles/base.css";

import App from "./App.vue";
import { useMachineStore } from "./stores/machine";
import { startSocket } from "./services/socket";

const app = createApp(App);
app.use(createPinia());
app.mount("#app");

// Jediný WebSocket modul plní store
startSocket(useMachineStore());
