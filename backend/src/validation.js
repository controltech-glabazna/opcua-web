"use strict";
/**
 * Validace požadavku na zápis ještě před odesláním na OPC server
 * a převod OPC StatusCode na srozumitelné české hlášky.
 */

/**
 * @returns {null | { httpStatus: number, error: string, statusCode: string }}
 */
function validateWrite(metadata, tag, value) {
    if (typeof tag !== "string" || tag === "") {
        return fail(400, "Chybí název tagu.", "BadNodeIdInvalid");
    }
    const meta = metadata && metadata.tags[tag];
    if (!meta) {
        return fail(404, `Neznámý tag „${tag}“.`, "BadNodeIdUnknown");
    }
    if (meta.role === "PV" || !meta.writable) {
        return fail(403, `Tag „${tag}“ je jen pro čtení – skutečnou hodnotu (PV) nelze zapisovat.`, "BadNotWritable");
    }

    switch (meta.dataType) {
        case "Boolean":
            if (typeof value !== "boolean") {
                return fail(400, "Hodnota musí být logická (true/false).", "BadTypeMismatch");
            }
            break;
        case "Double":
        case "Float":
        case "Int16":
        case "Int32":
        case "UInt16":
        case "UInt32":
            if (typeof value !== "number" || !Number.isFinite(value)) {
                return fail(400, "Hodnota musí být číslo.", "BadTypeMismatch");
            }
            if (meta.dataType !== "Double" && meta.dataType !== "Float" && !Number.isInteger(value)) {
                return fail(400, "Hodnota musí být celé číslo.", "BadTypeMismatch");
            }
            if (meta.range && (value < meta.range.low || value > meta.range.high)) {
                const unit = meta.unit && meta.unit.symbol ? ` ${meta.unit.symbol}` : "";
                return fail(
                    400,
                    `Hodnota ${value}${unit} je mimo povolený rozsah ${meta.range.low}–${meta.range.high}${unit}.`,
                    "BadOutOfRange"
                );
            }
            break;
        default:
            return fail(400, `Zápis datového typu ${meta.dataType} není podporován.`, "BadTypeMismatch");
    }
    return null;
}

const STATUS_MESSAGES = {
    BadOutOfRange: "Server odmítl hodnotu – je mimo povolený rozsah.",
    BadNotWritable: "Server odmítl zápis – tag je jen pro čtení.",
    BadUserAccessDenied: "Server odmítl zápis – nedostatečná oprávnění.",
    BadTypeMismatch: "Server odmítl zápis – nesprávný datový typ hodnoty.",
    BadNodeIdUnknown: "Tag na serveru neexistuje.",
    BadSessionClosed: "Spojení s OPC serverem bylo přerušeno.",
    BadSessionIdInvalid: "Spojení s OPC serverem bylo přerušeno.",
    BadTimeout: "OPC server neodpověděl včas."
};

function opcStatusMessage(statusName) {
    return STATUS_MESSAGES[statusName] || `Zápis se nezdařil (${statusName}).`;
}

function fail(httpStatus, error, statusCode) {
    return { httpStatus, error, statusCode };
}

module.exports = { validateWrite, opcStatusMessage };
