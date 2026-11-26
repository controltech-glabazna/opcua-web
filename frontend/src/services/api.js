/**
 * REST volání backendu.
 * @returns {Promise<{ ok: boolean, error?: string, statusCode?: string }>}
 */
export async function writeTag(tag, value) {
    try {
        const res = await fetch("/api/write", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tag, value })
        });
        let body = null;
        try {
            body = await res.json();
        } catch {
            /* tělo není JSON */
        }
        if (body && typeof body.ok === "boolean") return body;
        return { ok: false, error: `Neočekávaná odpověď serveru (HTTP ${res.status}).` };
    } catch {
        return { ok: false, error: "Server aplikace je nedostupný." };
    }
}
