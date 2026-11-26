"use strict";
/**
 * OPC UA klient stroje.
 *
 * Odpovědnosti:
 *   - připojení + session, zjištění indexu namespace z NamespaceArray
 *   - načtení metadat tagů (DisplayName, DataType, přístup, EURange, EngineeringUnits)
 *   - subscription na všechny tagy, aktuální hodnoty
 *   - automatické znovupřipojení s rostoucí prodlevou
 *   - zápis hodnoty
 *
 * Znovupřipojení řešíme sami: při jakékoli ztrátě spojení se vše (client,
 * session, subscription) zahodí a postaví znovu od začátku. Je to robustní
 * i vůči restartu serveru (nová session, případně jiný index namespace).
 *
 * Události:
 *   "connection" (connected: boolean)
 *   "metadata"   (metadata)
 *   "value"      (tag, { value, timestamp, status })
 */
const { EventEmitter } = require("events");
const path = require("path");
const { OPCUACertificateManager } = require("node-opcua-certificate-manager");
const {
    OPCUAClient,
    MessageSecurityMode,
    SecurityPolicy,
    AttributeIds,
    ClientSubscription,
    ClientMonitoredItemGroup,
    TimestampsToReturn,
    DataType,
    StatusCodes,
    BrowseDirection,
    NodeClassMask,
    resolveNodeId
} = require("node-opcua-client");
const { createLogger } = require("./logger");

const log = createLogger("OPC");

// ns=0;i=2255 – Server_NamespaceArray
const NAMESPACE_ARRAY_NODE = "ns=0;i=2255";
// Bity AccessLevel
const ACCESS_CURRENT_WRITE = 0x02;

class OpcClient extends EventEmitter {
    /**
     * @param {object} opcConfig      config.opc
     * @param {object} machineConfig  config.machine
     */
    constructor(opcConfig, machineConfig) {
        super();
        this.cfg = opcConfig;
        this.machineCfg = machineConfig;

        this.connected = false;
        this.namespaceIndex = null;
        this.metadata = null; // viz _buildMetadata()
        this.current = {}; // tag -> { value, timestamp, status }

        this._client = null;
        this._session = null;
        this._subscription = null;
        this._generation = 0; // zneplatní události ze starých připojení
        this._reconnectTimer = null;
        this._reconnectDelay = opcConfig.reconnectInitialDelayMs;
        this._stopping = false;
        this._failedAttempts = 0;
    }

    /** Seznam všech sledovaných tagů (string část NodeId). */
    get tagNames() {
        const m = this.machineCfg;
        const tags = [];
        for (const q of m.quantities) tags.push(`${m.name}.${q.key}.PV`, `${m.name}.${q.key}.SP`);
        tags.push(`${m.name}.${m.runningTag}`);
        return tags;
    }

    start() {
        this._stopping = false;
        this._connect();
    }

    async stop() {
        this._stopping = true;
        clearTimeout(this._reconnectTimer);
        this._reconnectTimer = null;
        await this._teardown();
        this._setConnected(false);
    }

    /**
     * Zapíše hodnotu tagu. Validaci (typ, rozsah, PV) dělá volající – zde jen
     * převod na Variant a zápis. Vrací StatusCode serveru.
     */
    async write(tag, value) {
        if (!this.connected || !this._session) {
            throw new Error("Not connected");
        }
        const meta = this.metadata.tags[tag];
        const dataType = DataType[meta.dataType];
        return this._session.write({
            nodeId: meta.nodeId,
            attributeId: AttributeIds.Value,
            value: { value: { dataType, value } }
        });
    }

    // ------------------------------------------------------------------
    // Připojení
    // ------------------------------------------------------------------

    /** Vlastní PKI složka (backend/pki) – certifikát klienta odpovídá jeho applicationUri. */
    _certificateManager() {
        if (!this._certManager) {
            this._certManager = new OPCUACertificateManager({
                rootFolder: path.join(__dirname, "..", "pki"),
                automaticallyAcceptUnknownCertificate: true
            });
        }
        return this._certManager;
    }

    async _connect() {
        if (this._stopping) return;
        const gen = ++this._generation;
        const endpoint = this.cfg.endpoint;

        try {
            if (this._failedAttempts === 0) log.info(`Připojuji k ${endpoint} ...`);

            const client = OPCUAClient.create({
                applicationName: "OPCUAWeb",
                clientName: "OPCUAWeb",
                clientCertificateManager: this._certificateManager(),
                endpointMustExist: false,
                securityMode: MessageSecurityMode.None,
                securityPolicy: SecurityPolicy.None,
                keepSessionAlive: true,
                requestedSessionTimeout: 60000,
                // Vestavěné znovupřipojení vypnuto – řešíme ho sami (viz výše)
                connectionStrategy: { maxRetry: 0, initialDelay: 500, maxDelay: 1000 }
            });
            this._client = client;

            client.on("connection_lost", () => this._onLost(gen, "spojení se serverem ztraceno"));
            client.on("close", (err) => {
                if (err) this._onLost(gen, `spojení uzavřeno (${err.message})`);
            });

            await client.connect(endpoint);
            if (gen !== this._generation) return;

            const session = await client.createSession();
            this._session = session;
            session.on("keepalive_failure", () => this._onLost(gen, "keepalive session selhal"));
            session.on("session_closed", () => this._onLost(gen, "session uzavřena serverem"));

            this.namespaceIndex = await this._resolveNamespaceIndex(session);
            const metadata = await this._buildMetadata(session);
            await this._readInitialValues(session, metadata);
            await this._subscribe(session, metadata, gen);
            if (gen !== this._generation) return;

            this.metadata = metadata;
            this._failedAttempts = 0;
            this._reconnectDelay = this.cfg.reconnectInitialDelayMs;
            log.info(
                `Připojeno k ${endpoint} (namespace ${this.cfg.namespaceUri} = ns=${this.namespaceIndex}, ` +
                    `${this.tagNames.length} tagů, subscription ${this.cfg.subscriptionIntervalMs} ms)`
            );
            this.emit("metadata", metadata);
            this._setConnected(true);
        } catch (err) {
            if (gen !== this._generation) return;
            this._failedAttempts++;
            // Opakované stejné chyby nelogovat pokaždé – jen první a pak každý 10. pokus
            if (this._failedAttempts === 1 || this._failedAttempts % 10 === 0) {
                log.warn(
                    `Připojení selhalo (pokus ${this._failedAttempts}): ${err.message}. ` +
                        `Další pokus za ${Math.round(this._reconnectDelay / 1000)} s`
                );
            }
            await this._teardown();
            this._scheduleReconnect();
        }
    }

    _onLost(gen, reason) {
        if (gen !== this._generation || this._stopping) return;
        this._generation++; // ignorovat další události z tohoto připojení
        if (this.connected) log.warn(`Odpojeno: ${reason}`);
        this._setConnected(false);
        this._teardown().finally(() => this._scheduleReconnect());
    }

    _scheduleReconnect() {
        if (this._stopping || this._reconnectTimer) return;
        const delay = this._reconnectDelay;
        this._reconnectDelay = Math.min(this._reconnectDelay * 2, this.cfg.reconnectMaxDelayMs);
        this._reconnectTimer = setTimeout(() => {
            this._reconnectTimer = null;
            this._connect();
        }, delay);
    }

    async _teardown() {
        const { _client: client, _session: session, _subscription: subscription } = this;
        this._client = this._session = this._subscription = null;

        const quietly = async (fn) => {
            try {
                await withTimeout(fn(), 2000);
            } catch {
                /* při ukončení nás chyby nezajímají */
            }
        };
        if (subscription) await quietly(() => subscription.terminate());
        if (session) await quietly(() => session.close());
        if (client) {
            client.removeAllListeners();
            await quietly(() => client.disconnect());
        }
    }

    _setConnected(value) {
        if (this.connected === value) return;
        this.connected = value;
        this.emit("connection", value);
    }

    // ------------------------------------------------------------------
    // Namespace + metadata
    // ------------------------------------------------------------------

    async _resolveNamespaceIndex(session) {
        const dv = await session.read({ nodeId: NAMESPACE_ARRAY_NODE, attributeId: AttributeIds.Value });
        const nsArray = dv.value.value || [];
        const index = nsArray.indexOf(this.cfg.namespaceUri);
        if (index < 0) {
            throw new Error(`Namespace ${this.cfg.namespaceUri} na serveru neexistuje`);
        }
        return index;
    }

    nodeIdOf(tag) {
        return `ns=${this.namespaceIndex};s=${tag}`;
    }

    async _buildMetadata(session) {
        const m = this.machineCfg;
        const machineDisplayName = await this._readDisplayName(session, this.nodeIdOf(m.name));

        const tags = {};
        const quantities = [];

        for (const q of m.quantities) {
            const quantityDisplayName = await this._readDisplayName(session, this.nodeIdOf(`${m.name}.${q.key}`));
            const pvTag = `${m.name}.${q.key}.PV`;
            const spTag = `${m.name}.${q.key}.SP`;
            tags[pvTag] = await this._readTagMeta(session, pvTag, { role: "PV", quantity: q.key });
            tags[spTag] = await this._readTagMeta(session, spTag, { role: "SP", quantity: q.key });

            const pv = tags[pvTag];
            quantities.push({
                key: q.key,
                label: q.label || quantityDisplayName,
                displayName: quantityDisplayName,
                decimals: q.decimals ?? 2,
                range: pv.range,
                unit: pv.unit,
                pv: pvTag,
                sp: spTag
            });
        }

        const runningTag = `${m.name}.${m.runningTag}`;
        tags[runningTag] = await this._readTagMeta(session, runningTag, { role: "Running", quantity: null });

        return {
            machine: { name: m.name, displayName: machineDisplayName },
            namespaceUri: this.cfg.namespaceUri,
            namespaceIndex: this.namespaceIndex,
            historyDurationMs: null, // doplní index.js
            quantities,
            running: runningTag,
            tags
        };
    }

    async _readDisplayName(session, nodeId) {
        const dv = await session.read({ nodeId, attributeId: AttributeIds.DisplayName });
        if (dv.statusCode !== StatusCodes.Good) {
            throw new Error(`Uzel ${nodeId} nelze přečíst (${dv.statusCode.name})`);
        }
        return dv.value.value.text;
    }

    async _readTagMeta(session, tag, extra) {
        const nodeId = this.nodeIdOf(tag);
        const [dn, dt, ual] = await session.read([
            { nodeId, attributeId: AttributeIds.DisplayName },
            { nodeId, attributeId: AttributeIds.DataType },
            { nodeId, attributeId: AttributeIds.UserAccessLevel }
        ]);
        if (dn.statusCode !== StatusCodes.Good) {
            throw new Error(`Tag ${tag} na serveru neexistuje (${dn.statusCode.name})`);
        }

        // DataType je NodeId – pro vestavěné typy ns=0;i=<DataType enum>
        const dataTypeNodeId = dt.value.value;
        const dataType = dataTypeNodeId.namespace === 0 ? DataType[dataTypeNodeId.value] : String(dataTypeNodeId);

        const meta = {
            tag,
            nodeId,
            displayName: dn.value.value.text,
            dataType,
            writable: (ual.value.value & ACCESS_CURRENT_WRITE) !== 0,
            range: null,
            unit: null,
            ...extra
        };

        // Vlastnosti EURange / EngineeringUnits (jen analogové tagy)
        const props = await this._readProperties(session, nodeId, ["EURange", "EngineeringUnits"]);
        if (props.EURange) {
            meta.range = { low: props.EURange.low, high: props.EURange.high };
        }
        if (props.EngineeringUnits) {
            const eu = props.EngineeringUnits;
            meta.unit = {
                symbol: eu.displayName && eu.displayName.text,
                description: eu.description && eu.description.text,
                unitId: eu.unitId
            };
        }
        return meta;
    }

    /** Najde vlastnosti (HasProperty) podle BrowseName a přečte jejich hodnoty. */
    async _readProperties(session, nodeId, names) {
        const result = await session.browse({
            nodeId,
            referenceTypeId: resolveNodeId("HasProperty"),
            browseDirection: BrowseDirection.Forward,
            includeSubtypes: true,
            nodeClassMask: NodeClassMask.Variable,
            resultMask: 63
        });
        const refs = (result.references || []).filter((r) => names.includes(r.browseName.name));
        if (refs.length === 0) return {};

        const values = await session.read(refs.map((r) => ({ nodeId: r.nodeId, attributeId: AttributeIds.Value })));
        const out = {};
        refs.forEach((r, i) => {
            if (values[i].statusCode === StatusCodes.Good) out[r.browseName.name] = values[i].value.value;
        });
        return out;
    }

    // ------------------------------------------------------------------
    // Hodnoty + subscription
    // ------------------------------------------------------------------

    async _readInitialValues(session, metadata) {
        const tags = Object.keys(metadata.tags);
        const values = await session.read(
            tags.map((tag) => ({ nodeId: metadata.tags[tag].nodeId, attributeId: AttributeIds.Value }))
        );
        tags.forEach((tag, i) => this._storeValue(tag, values[i], false));
    }

    async _subscribe(session, metadata, gen) {
        const interval = this.cfg.subscriptionIntervalMs;
        const subscription = ClientSubscription.create(session, {
            requestedPublishingInterval: interval,
            requestedLifetimeCount: 120,
            requestedMaxKeepAliveCount: 10,
            maxNotificationsPerPublish: 100,
            publishingEnabled: true,
            priority: 10
        });
        this._subscription = subscription;

        await new Promise((resolve, reject) => {
            subscription.once("started", resolve);
            subscription.once("internal_error", reject);
        });
        subscription.on("terminated", () => this._onLost(gen, "subscription ukončena"));
        subscription.on("internal_error", (err) => this._onLost(gen, `chyba subscription: ${err.message}`));

        const tags = Object.keys(metadata.tags);
        const group = ClientMonitoredItemGroup.create(
            subscription,
            tags.map((tag) => ({ nodeId: metadata.tags[tag].nodeId, attributeId: AttributeIds.Value })),
            { samplingInterval: interval, discardOldest: true, queueSize: 1 },
            TimestampsToReturn.Both
        );
        group.on("changed", (item, dataValue, index) => {
            if (gen !== this._generation) return;
            this._storeValue(tags[index], dataValue, true);
        });
        await new Promise((resolve, reject) => {
            group.once("initialized", resolve);
            group.once("err", (msg) => reject(new Error(msg)));
        });
    }

    _storeValue(tag, dataValue, emit) {
        const ts = dataValue.sourceTimestamp || dataValue.serverTimestamp;
        const sample = {
            value: dataValue.value ? dataValue.value.value : null,
            timestamp: ts ? ts.getTime() : Date.now(),
            status: dataValue.statusCode.name
        };
        // Budoucí časy (rozjeté hodiny) oříznout na „teď“
        if (sample.timestamp > Date.now() + 1000) sample.timestamp = Date.now();
        this.current[tag] = sample;
        if (emit) this.emit("value", tag, sample);
    }
}

function withTimeout(promise, ms) {
    let timer;
    return Promise.race([
        Promise.resolve(promise).finally(() => clearTimeout(timer)),
        new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error("timeout")), ms);
        })
    ]);
}

module.exports = { OpcClient };
