"use strict";
/**
 * Minimalistický logger do konzole s časovou značkou a oblastí (OPC, WS, API...).
 */

function stamp() {
    const d = new Date();
    const pad = (n, w = 2) => String(n).padStart(w, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

function createLogger(area) {
    const prefix = area.padEnd(4);
    return {
        info: (...args) => console.log(stamp(), prefix, ...args),
        warn: (...args) => console.warn(stamp(), prefix, "WARN", ...args),
        error: (...args) => console.error(stamp(), prefix, "ERROR", ...args)
    };
}

module.exports = { createLogger };
