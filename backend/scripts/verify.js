"use strict";
/**
 * Ověření backendu proti běžícímu simulátoru (backend musí běžet).
 *
 *   npm run verify            (výchozí http://localhost:3000)
 *   BACKEND_URL=http://host:port npm run verify
 *
 * Testuje: WS init, živé updaty, zápis SP (a návrat původní hodnoty),
 * zápis mimo rozsah, zápis do PV, neznámý tag, špatný typ, Start/Stop.
 */
const WebSocket = require("ws");

const BASE = process.env.BACKEND_URL || "http://localhost:3000";
const WS_URL = BASE.replace(/^http/, "ws") + "/ws";

let failures = 0;
function check(name, cond, detail = "") {
    console.log(`${cond ? "  OK  " : "  FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
    if (!cond) failures++;
}

async function write(tag, value) {
    const res = await fetch(`${BASE}/api/write`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tag, value })
    });
    return { http: res.status, body: await res.json() };
}

function connectWs() {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(WS_URL);
        const messages = [];
        ws.on("message", (data) => messages.push(JSON.parse(data)));
        ws.once("open", () => resolve({ ws, messages }));
        ws.once("error", reject);
    });
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(messages, predicate, timeoutMs = 3000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        const m = messages.find(predicate);
        if (m) return m;
        await delay(50);
    }
    return null;
}

async function main() {
    console.log(`Backend: ${BASE}\n`);

    // --- WebSocket init ---------------------------------------------------
    console.log("WebSocket");
    const { ws, messages } = await connectWs();
    const init = await waitFor(messages, (m) => m.type === "init");
    check("init zpráva přijata", !!init);
    check("OPC připojeno", init && init.connection.opcConnected === true);
    const md = init && init.metadata;
    check("metadata: 3 veličiny", md && md.quantities.length === 3, md && md.quantities.map((q) => q.key).join(", "));
    check("metadata: 7 tagů", md && Object.keys(md.tags).length === 7);
    const temp = md && md.quantities.find((q) => q.key === "Temperature");
    check(
        "metadata: EURange + jednotka teploty",
        temp && temp.range.low === 0 && temp.range.high === 150 && !!temp.unit.symbol,
        temp && `${temp.range.low}–${temp.range.high} ${temp.unit.symbol}`
    );
    check("current: 7 hodnot", init && Object.keys(init.current).length === 7);
    check("history: obsahuje tagy", init && Object.keys(init.history).length > 0);

    const upd = await waitFor(messages, (m) => m.type === "update", 3000);
    check("živé updaty chodí", !!upd, upd && `${upd.tag} = ${upd.value}`);

    // --- Zápis SP ---------------------------------------------------------
    console.log("\nZápis");
    const spTag = "Machine1.Temperature.SP";
    const original = init.current[spTag].value;
    const target = original === 65 ? 66 : 65;
    let r = await write(spTag, target);
    check(`zápis ${spTag} = ${target}`, r.http === 200 && r.body.ok === true, JSON.stringify(r.body));
    const echoed = await waitFor(messages, (m) => m.type === "update" && m.tag === spTag && m.value === target);
    check("nová hodnota SP přišla přes WebSocket", !!echoed);
    r = await write(spTag, original);
    check(`návrat ${spTag} = ${original}`, r.body.ok === true);

    // --- Chybové stavy ----------------------------------------------------
    r = await write(spTag, 200);
    check("zápis mimo rozsah odmítnut", r.http === 400 && r.body.statusCode === "BadOutOfRange", r.body.error);
    r = await write("Machine1.Pressure.SP", -1);
    check("zápis pod rozsah odmítnut", r.body.ok === false && r.body.statusCode === "BadOutOfRange", r.body.error);
    r = await write("Machine1.Temperature.PV", 50);
    check("zápis do PV odmítnut", r.http === 403 && r.body.statusCode === "BadNotWritable", r.body.error);
    r = await write("Machine1.Nothing.SP", 1);
    check("neznámý tag odmítnut", r.http === 404 && r.body.statusCode === "BadNodeIdUnknown", r.body.error);
    r = await write(spTag, "60");
    check("text místo čísla odmítnut", r.http === 400 && r.body.statusCode === "BadTypeMismatch", r.body.error);
    r = await write("Machine1.Running", 1);
    check("číslo místo bool odmítnuto", r.http === 400 && r.body.statusCode === "BadTypeMismatch", r.body.error);

    // --- Start/Stop -------------------------------------------------------
    console.log("\nStart/Stop");
    const runningTag = "Machine1.Running";
    const wasRunning = init.current[runningTag].value;
    r = await write(runningTag, !wasRunning);
    check(`Running = ${!wasRunning}`, r.body.ok === true);
    const runEcho = await waitFor(messages, (m) => m.type === "update" && m.tag === runningTag && m.value === !wasRunning);
    check("změna Running přišla přes WebSocket", !!runEcho);
    r = await write(runningTag, wasRunning);
    check(`návrat Running = ${wasRunning}`, r.body.ok === true);

    ws.close();
    console.log(failures ? `\n${failures} test(ů) selhalo.` : "\nVše v pořádku.");
    process.exit(failures ? 1 : 0);
}

main().catch((err) => {
    console.error("Ověření selhalo:", err.message);
    process.exit(1);
});
