"use strict";
/**
 * WebSocket hub na /ws.
 *
 * server -> klient:
 *   { type: "init", connection: { opcConnected }, metadata, current, history }
 *   { type: "update", tag, value, timestamp, status }
 *   { type: "connection", opcConnected }
 */
const { WebSocketServer, WebSocket } = require("ws");
const { createLogger } = require("./logger");

const log = createLogger("WS");
const PING_INTERVAL_MS = 15000;

class WsHub {
    /**
     * @param {import("http").Server} httpServer
     * @param {() => object} buildInit  vrátí aktuální init zprávu
     */
    constructor(httpServer, buildInit) {
        this.buildInit = buildInit;
        this.wss = new WebSocketServer({ server: httpServer, path: "/ws" });
        this.wss.on("connection", (ws, req) => this._onConnection(ws, req));

        // Detekce mrtvých klientů (uspaný notebook, spadlá síť...)
        this._pingTimer = setInterval(() => {
            for (const ws of this.wss.clients) {
                if (ws.isAlive === false) {
                    ws.terminate();
                    continue;
                }
                ws.isAlive = false;
                ws.ping();
            }
        }, PING_INTERVAL_MS);
    }

    _onConnection(ws, req) {
        const addr = `${req.socket.remoteAddress}:${req.socket.remotePort}`;
        ws.isAlive = true;
        ws.on("pong", () => (ws.isAlive = true));
        log.info(`Klient připojen ${addr} (celkem ${this.wss.clients.size})`);
        ws.on("close", () => log.info(`Klient odpojen ${addr} (celkem ${this.wss.clients.size})`));
        ws.on("error", (err) => log.warn(`Chyba klienta ${addr}: ${err.message}`));
        // Klient nic neposílá – případné zprávy ignorujeme
        ws.send(JSON.stringify(this.buildInit()));
    }

    broadcast(message) {
        const data = JSON.stringify(message);
        for (const ws of this.wss.clients) {
            if (ws.readyState === WebSocket.OPEN) ws.send(data);
        }
    }

    /** Pošle init znovu všem (např. po znovupřipojení k OPC se mohla změnit metadata). */
    broadcastInit() {
        if (this.wss.clients.size === 0) return;
        this.broadcast(this.buildInit());
    }

    close() {
        clearInterval(this._pingTimer);
        return new Promise((resolve) => {
            for (const ws of this.wss.clients) ws.close(1001, "Server se ukončuje");
            this.wss.close(() => resolve());
        });
    }
}

module.exports = { WsHub };
