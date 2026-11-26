"use strict";
/**
 * Vstupní bod backendu: OPC UA klient + Express (REST, statický frontend) + WebSocket.
 * Ctrl+C = čisté ukončení (subscription, session, spojení, HTTP, WS).
 */
const fs = require("fs");
const http = require("http");
const path = require("path");
const express = require("express");

const config = require("../config");
const { OpcClient } = require("./opcClient");
const { TagHistory } = require("./history");
const { WsHub } = require("./wsHub");
const { createApiRouter } = require("./api");
const { createLogger } = require("./logger");

const log = createLogger("APP");

function main() {
    const opc = new OpcClient(config.opc, config.machine);
    const history = new TagHistory(config.history.durationMs, config.opc.subscriptionIntervalMs);

    // --- HTTP ---------------------------------------------------------------
    const app = express();
    app.disable("x-powered-by");
    app.use("/api", createApiRouter(opc));

    const { staticDir } = config.http;
    if (fs.existsSync(path.join(staticDir, "index.html"))) {
        app.use(express.static(staticDir));
        // SPA fallback
        app.get(/^\/(?!api\/|ws$).*/, (req, res) => res.sendFile(path.join(staticDir, "index.html")));
    } else {
        app.get("/", (req, res) =>
            res
                .type("text")
                .send("Frontend není sestaven. Spusťte `npm run build`, nebo pro vývoj `npm run dev` (Vite na :5173).")
        );
    }

    const server = http.createServer(app);

    // --- WebSocket ----------------------------------------------------------
    const hub = new WsHub(server, () => ({
        type: "init",
        connection: { opcConnected: opc.connected },
        metadata: opc.metadata ? { ...opc.metadata, historyDurationMs: config.history.durationMs } : null,
        current: opc.current,
        history: history.getAll()
    }));

    // --- Napojení OPC -> historie + WS --------------------------------------
    let initialValuesStored = false;
    opc.on("metadata", () => {
        // Počáteční hodnoty (přečtené před subscription) uložit do historie
        for (const [tag, s] of Object.entries(opc.current)) {
            if (typeof s.value === "number" || typeof s.value === "boolean") history.add(tag, s.timestamp, s.value);
        }
        initialValuesStored = true;
    });

    opc.on("value", (tag, sample) => {
        history.add(tag, sample.timestamp, sample.value);
        hub.broadcast({ type: "update", tag, ...sample });
    });

    opc.on("connection", (connected) => {
        if (connected) {
            // Po (znovu)připojení poslat klientům kompletní stav (metadata + hodnoty + historie)
            hub.broadcastInit();
        } else if (initialValuesStored) {
            // Mezera v trendu po dobu výpadku
            const now = Date.now();
            for (const tag of opc.tagNames) history.add(tag, now, null);
        }
        hub.broadcast({ type: "connection", opcConnected: connected });
    });

    // --- Start --------------------------------------------------------------
    server.on("error", (err) => {
        log.error(`HTTP server: ${err.message}`);
        process.exit(1);
    });
    server.listen(config.http.port, () => {
        log.info(`HTTP server běží na http://localhost:${config.http.port} (WebSocket /ws, REST /api)`);
        opc.start();
    });

    // --- Čisté ukončení -----------------------------------------------------
    let stopping = false;
    const shutdown = async (signal) => {
        if (stopping) return;
        stopping = true;
        log.info(`${signal} – ukončuji...`);
        const force = setTimeout(() => {
            log.warn("Ukončení trvá příliš dlouho, vynucuji konec.");
            process.exit(1);
        }, 8000);
        try {
            await hub.close();
            await opc.stop();
            log.info("OPC spojení uzavřeno.");
            await new Promise((resolve) => server.close(resolve));
            log.info("HTTP server zastaven. Nashledanou.");
            clearTimeout(force);
            process.exit(0);
        } catch (err) {
            log.error(`Chyba při ukončování: ${err.message}`);
            process.exit(1);
        }
    };
    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main();
