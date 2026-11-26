# OPC UA Web – dashboard stroje

Webová aplikace pro monitoring a řízení stroje přes OPC UA. Zobrazuje živé hodnoty
(teplota, tlak, otáčky), trend posledních 5 minut a umožňuje nastavovat žádané
hodnoty (SP) a stroj spouštět/zastavovat.

```
Prohlížeč (Vue 3)  ──WebSocket /ws──►  Backend (Node.js)  ──OPC UA──►  Simulátor stroje
                   ──POST /api/write─►  Express + ws                    opc.tcp://127.0.0.1:4860
```

## Požadavky

- Node.js 20 LTS nebo novější (npm 10)
- Běžící OPC UA simulátor stroje (samostatný projekt `OPCUAMachineSimulator`):
  `opc.tcp://127.0.0.1:4860/UA/MachineSimulator`, Security None, anonymní přístup

> Na vývojovém PC jsou porty 4840–4850 přesměrované (`netsh portproxy`) do virtuálu –
> proto se vždy používá **127.0.0.1:4860**.

## Instalace

```bash
npm install
```

Jde o npm workspaces monorepo – jeden `npm install` v kořeni nainstaluje backend i frontend.

## Spuštění

### Vývoj

```bash
npm run dev
```

Spustí současně backend (port 3000, restart při změně kódu) a Vite dev server
(http://localhost:5173, hot reload). Vite přeposílá `/api` a `/ws` na backend.
Otevřete **http://localhost:5173**.

### Produkce

```bash
npm run build   # sestaví frontend do frontend/dist
npm start       # spustí backend, který servíruje sestavený frontend
```

Otevřete **http://localhost:3000**.

### Ověření backendu

S běžícím simulátorem a backendem:

```bash
npm run verify
```

Skript (`backend/scripts/verify.js`) ověří WebSocket `init`/`update`, zápis SP (a vrátí
původní hodnotu), odmítnutí zápisu mimo rozsah, do PV, neznámého tagu a špatného typu
a přepnutí Start/Stop.

Ukončení backendu: **Ctrl+C** – uzavře subscription, session i spojení s OPC serverem.

## Konfigurace

Vše je v `backend/config.js`:

| Klíč | Výchozí | Popis |
| --- | --- | --- |
| `opc.endpoint` | `opc.tcp://127.0.0.1:4860/UA/MachineSimulator` | OPC UA endpoint (env `OPC_ENDPOINT`) |
| `opc.namespaceUri` | `urn:controltech:machine-simulator` | URI namespace; index se zjišťuje za běhu z `NamespaceArray` |
| `opc.subscriptionIntervalMs` | `500` | publishing/sampling interval subscription |
| `opc.reconnectInitialDelayMs` / `reconnectMaxDelayMs` | `1000` / `10000` | prodleva znovupřipojení (zdvojuje se do maxima) |
| `http.port` | `3000` | HTTP/WebSocket port (env `PORT`) |
| `history.durationMs` | `300000` | délka historie pro trend (5 min) |
| `machine.name` | `Machine1` | kořen NodeId tagů |
| `machine.quantities` | Temperature, Pressure, Speed | veličiny: `key`, český `label`, počet desetinných míst `decimals` |

Rozsahy (EURange), jednotky (EngineeringUnits) a názvy (DisplayName) se čtou ze serveru –
v kódu nejsou natvrdo. `label` je jen český popisek pro UI (bez něj se použije DisplayName).

Frontend: motiv lze vynutit parametrem URL `?theme=light` / `?theme=dark` (např. pro
nástěnný displej); jinak se pamatuje volba v `localStorage`. Pro jiný backend při vývoji:
`BACKEND_URL=http://host:3000 npm run dev`.

## Tagy

| Tag (NodeId `ns=<idx>;s=…`) | Typ | Přístup |
| --- | --- | --- |
| `Machine1.Temperature.PV` / `.SP` | Double, °C, 0–150 | PV čtení, SP čtení/zápis |
| `Machine1.Pressure.PV` / `.SP` | Double, bar, 0–10 | PV čtení, SP čtení/zápis |
| `Machine1.Speed.PV` / `.SP` | Double, r/min, 0–3000 | PV čtení, SP čtení/zápis |
| `Machine1.Running` | Boolean | čtení/zápis |

## API

### WebSocket `/ws`

Klient nic neposílá, jen přijímá JSON zprávy.

**`init`** – hned po připojení a znovu po každém (znovu)připojení backendu k OPC serveru:

```json
{
  "type": "init",
  "connection": { "opcConnected": true },
  "metadata": {
    "machine": { "name": "Machine1", "displayName": "Machine1" },
    "namespaceUri": "urn:controltech:machine-simulator",
    "namespaceIndex": 2,
    "historyDurationMs": 300000,
    "running": "Machine1.Running",
    "quantities": [
      {
        "key": "Temperature", "label": "Teplota", "displayName": "Temperature", "decimals": 1,
        "range": { "low": 0, "high": 150 },
        "unit": { "symbol": "°C", "description": "degree Celsius", "unitId": 4408652 },
        "pv": "Machine1.Temperature.PV", "sp": "Machine1.Temperature.SP"
      }
    ],
    "tags": {
      "Machine1.Temperature.SP": {
        "tag": "Machine1.Temperature.SP", "nodeId": "ns=2;s=Machine1.Temperature.SP",
        "displayName": "SP", "dataType": "Double", "writable": true,
        "role": "SP", "quantity": "Temperature",
        "range": { "low": 0, "high": 150 }, "unit": { "symbol": "°C" }
      }
    }
  },
  "current": {
    "Machine1.Temperature.PV": { "value": 60.12, "timestamp": 1764160000000, "status": "Good" }
  },
  "history": {
    "Machine1.Temperature.PV": [[1764159700000, 59.9], [1764159700500, 60.1]]
  }
}
```

`metadata` je `null`, dokud se backend k OPC serveru ani jednou nepřipojil. Historie je
pole `[timestamp_ms, hodnota]`; `null` hodnota značí mezeru (výpadek spojení).

**`update`** – při změně hodnoty tagu:

```json
{ "type": "update", "tag": "Machine1.Speed.PV", "value": 1497.3, "timestamp": 1764160000500, "status": "Good" }
```

**`connection`** – při změně stavu spojení backend ↔ OPC server:

```json
{ "type": "connection", "opcConnected": false }
```

### REST `POST /api/write`

```json
{ "tag": "Machine1.Temperature.SP", "value": 72.5 }
```

Odpověď `200 { "ok": true }` nebo chyba `{ "ok": false, "error": "<česká hláška>", "statusCode": "<OPC StatusCode>" }`:

| HTTP | `statusCode` | Kdy |
| --- | --- | --- |
| 400 | `BadOutOfRange` | hodnota mimo EURange (kontroluje se před odesláním na server) |
| 400 | `BadTypeMismatch` | špatný typ (SP = číslo, Running = true/false) |
| 400 | `BadDecodingError` | neplatné JSON tělo |
| 403 | `BadNotWritable` | zápis do PV nebo jiného jen-pro-čtení tagu |
| 404 | `BadNodeIdUnknown` | neznámý tag |
| 503 | `BadNotConnected` | backend není připojen k OPC serveru |
| 502 | OPC kód serveru | server zápis odmítl (např. `BadOutOfRange`) nebo selhala komunikace |

Příklad:

```bash
curl -X POST http://localhost:3000/api/write -H "Content-Type: application/json" \
     -d '{"tag":"Machine1.Running","value":false}'
```

## Chování při výpadku

- **OPC server nedostupný** – backend se znovu připojuje (1 s, 2 s, 4 s … max 10 s), po
  obnovení vytvoří novou session i subscription, znovu zjistí index namespace a pošle
  klientům nový `init`. Do historie zapíše mezeru.
- **Backend nedostupný** – frontend znovu připojuje WebSocket s backoffem (1 s … 10 s, ±20 %).
- Během výpadku UI zobrazí banner „Spojení ztraceno – obnovuji…“, hodnoty zešednou
  a zápisy (SP, Start/Stop) jsou zakázané.

## Struktura

```
backend/
  config.js            konfigurace
  src/index.js         start, napojení OPC -> historie -> WS, Ctrl+C
  src/opcClient.js     OPC UA klient (připojení, metadata, subscription, zápis, reconnect)
  src/history.js       kruhový buffer historie
  src/validation.js    validace zápisu + české hlášky
  src/api.js           POST /api/write
  src/wsHub.js         WebSocket /ws
  scripts/verify.js    ověření proti simulátoru
frontend/
  src/stores/machine.js   Pinia store
  src/services/socket.js  WebSocket (jediný zdroj dat pro store)
  src/services/api.js     REST zápis
  src/components/         AppHeader, TagCard, RangeBar, SetpointInput, TrendChart, …
  src/styles/tokens.css   design tokeny (tmavý / světlý motiv)
```
