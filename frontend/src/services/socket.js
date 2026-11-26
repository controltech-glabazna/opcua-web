/**
 * Jediný WebSocket modul aplikace – přijímá zprávy z backendu a plní store.
 * Při výpadku se automaticky znovu připojuje s rostoucí prodlevou (backoff).
 */
const INITIAL_DELAY_MS = 1000;
const MAX_DELAY_MS = 10000;

let socket = null;
let retryTimer = null;
let delay = INITIAL_DELAY_MS;
let started = false;

function socketUrl() {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${location.host}/ws`;
}

export function startSocket(store) {
    if (started) return;
    started = true;

    function connect() {
        clearTimeout(retryTimer);
        retryTimer = null;

        const ws = new WebSocket(socketUrl());
        socket = ws;

        ws.onopen = () => {
            delay = INITIAL_DELAY_MS;
            store.setWsConnected(true);
        };

        ws.onmessage = (event) => {
            let msg;
            try {
                msg = JSON.parse(event.data);
            } catch {
                return;
            }
            switch (msg.type) {
                case "init":
                    store.applyInit(msg);
                    break;
                case "update":
                    store.applyUpdate(msg);
                    break;
                case "connection":
                    store.setOpcConnected(msg.opcConnected);
                    break;
            }
        };

        ws.onclose = () => {
            if (socket !== ws) return;
            socket = null;
            store.setWsConnected(false);
            scheduleReconnect();
        };

        // Po chybě vždy přijde close – reconnect řeší onclose
        ws.onerror = () => {};
    }

    function scheduleReconnect() {
        if (retryTimer) return;
        // ±20 % jitter, ať se po restartu serveru všichni klienti nepřipojují naráz
        const wait = delay * (0.8 + Math.random() * 0.4);
        delay = Math.min(delay * 2, MAX_DELAY_MS);
        retryTimer = setTimeout(connect, wait);
    }

    // Návrat sítě / probuzení karty – zkusit hned, nečekat na backoff
    const retryNow = () => {
        if (!socket && retryTimer) {
            delay = INITIAL_DELAY_MS;
            connect();
        }
    };
    window.addEventListener("online", retryNow);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") retryNow();
    });

    connect();
}
