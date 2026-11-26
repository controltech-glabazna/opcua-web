"use strict";
/**
 * REST API.
 *   POST /api/write { tag, value } -> { ok: true } | { ok: false, error, statusCode }
 */
const express = require("express");
const { validateWrite, opcStatusMessage } = require("./validation");
const { createLogger } = require("./logger");

const log = createLogger("API");

function createApiRouter(opc) {
    const router = express.Router();
    router.use(express.json({ limit: "10kb" }));

    router.post("/write", async (req, res) => {
        const { tag, value } = req.body || {};
        const shown = `${tag} = ${JSON.stringify(value)}`;

        if (!opc.connected || !opc.metadata) {
            log.warn(`Zápis ${shown} odmítnut: není spojení s OPC serverem`);
            return res.status(503).json({
                ok: false,
                error: "Není spojení s OPC serverem – zápis nyní nelze provést.",
                statusCode: "BadNotConnected"
            });
        }

        const invalid = validateWrite(opc.metadata, tag, value);
        if (invalid) {
            log.warn(`Zápis ${shown} odmítnut validací: ${invalid.statusCode}`);
            return res.status(invalid.httpStatus).json({ ok: false, error: invalid.error, statusCode: invalid.statusCode });
        }

        try {
            const statusCode = await opc.write(tag, value);
            if (statusCode.isGood()) {
                log.info(`Zápis ${shown} OK`);
                return res.json({ ok: true });
            }
            log.warn(`Zápis ${shown} odmítnut serverem: ${statusCode.name}`);
            return res.status(502).json({ ok: false, error: opcStatusMessage(statusCode.name), statusCode: statusCode.name });
        } catch (err) {
            log.error(`Zápis ${shown} selhal: ${err.message}`);
            return res.status(502).json({
                ok: false,
                error: "Zápis se nezdařil – chyba komunikace s OPC serverem.",
                statusCode: "BadCommunicationError"
            });
        }
    });

    // Neplatné JSON tělo apod.
    router.use((err, req, res, next) => {
        if (err.type === "entity.parse.failed") {
            return res.status(400).json({ ok: false, error: "Neplatný JSON v požadavku.", statusCode: "BadDecodingError" });
        }
        next(err);
    });

    return router;
}

module.exports = { createApiRouter };
