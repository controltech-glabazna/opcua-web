"use strict";
/**
 * Konfigurace backendu – vše nastavitelné je na jednom místě.
 * Hodnoty lze přebít proměnnými prostředí (viz README).
 */
const path = require("path");

module.exports = {
    opc: {
        // Pozor: porty 4840–4850 jsou na tomto PC přesměrované do virtuálu -> 4860
        endpoint: process.env.OPC_ENDPOINT || "opc.tcp://127.0.0.1:4860/UA/MachineSimulator",
        // Index namespace se zjišťuje za běhu z NamespaceArray podle URI
        namespaceUri: "urn:controltech:machine-simulator",
        // Interval subscription (publishing i sampling) [ms]
        subscriptionIntervalMs: 500,
        // Prodleva mezi pokusy o znovupřipojení [ms] – roste až do max
        reconnectInitialDelayMs: 1000,
        reconnectMaxDelayMs: 10000
    },

    http: {
        port: Number(process.env.PORT) || 3000,
        // Sestavený frontend, který backend servíruje v produkci (npm start)
        staticDir: path.join(__dirname, "..", "frontend", "dist")
    },

    history: {
        // Délka historie pro trend [ms]
        durationMs: 5 * 60 * 1000
    },

    machine: {
        // Kořen NodeId tagů: Machine1.<veličina>.PV / .SP, Machine1.Running
        name: "Machine1",
        runningTag: "Running",
        // Veličiny v pořadí zobrazení. label = český popisek pro UI (název z OPC
        // DisplayName se použije, když label chybí), decimals = počet desetinných míst.
        quantities: [
            { key: "Temperature", label: "Teplota", decimals: 1 },
            { key: "Pressure", label: "Tlak", decimals: 2 },
            { key: "Speed", label: "Otáčky", decimals: 0 }
        ]
    }
};
