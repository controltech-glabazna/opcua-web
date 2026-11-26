"use strict";
/**
 * Kruhový buffer vzorků [timestamp(ms), value] pro jeden tag.
 *
 * Kapacita je pevná; nejstarší vzorky se přepisují. Při čtení se vrací jen
 * vzorky v časovém okně – plus poslední vzorek PŘED oknem (posunutý na začátek
 * okna), aby se hodnota, která se dlouho nezměnila (typicky SP), z trendu
 * neztratila.
 */
class RingBuffer {
    constructor(capacity) {
        if (!Number.isInteger(capacity) || capacity < 1) {
            throw new Error("RingBuffer capacity must be a positive integer");
        }
        this.capacity = capacity;
        this._items = new Array(capacity);
        this._start = 0; // index nejstaršího prvku
        this.size = 0;
    }

    push(item) {
        const end = (this._start + this.size) % this.capacity;
        this._items[end] = item;
        if (this.size < this.capacity) {
            this.size++;
        } else {
            this._start = (this._start + 1) % this.capacity;
        }
    }

    /** i-tý prvek od nejstaršího */
    at(i) {
        return this._items[(this._start + i) % this.capacity];
    }

    last() {
        return this.size ? this.at(this.size - 1) : undefined;
    }

    toArray() {
        const out = new Array(this.size);
        for (let i = 0; i < this.size; i++) out[i] = this.at(i);
        return out;
    }

    clear() {
        this._items = new Array(this.capacity);
        this._start = 0;
        this.size = 0;
    }
}

class TagHistory {
    /**
     * @param {number} durationMs  délka okna historie
     * @param {number} intervalMs  očekávaný interval vzorků (pro výpočet kapacity)
     */
    constructor(durationMs, intervalMs) {
        this.durationMs = durationMs;
        // 2× rezerva pro případ častějších notifikací
        this._capacity = Math.ceil(durationMs / intervalMs) * 2 + 10;
        this._buffers = new Map();
    }

    add(tag, timestamp, value) {
        let buf = this._buffers.get(tag);
        if (!buf) {
            buf = new RingBuffer(this._capacity);
            this._buffers.set(tag, buf);
        }
        const last = buf.last();
        // Ochrana proti vzorkům mimo pořadí (např. po znovupřipojení)
        if (last && timestamp < last[0]) timestamp = last[0];
        buf.push([timestamp, value]);
    }

    /** Vzorky jednoho tagu v okně [now - duration, now]. */
    get(tag, now = Date.now()) {
        const buf = this._buffers.get(tag);
        if (!buf || buf.size === 0) return [];
        const cutoff = now - this.durationMs;
        const out = [];
        let carry = null;
        for (let i = 0; i < buf.size; i++) {
            const s = buf.at(i);
            if (s[0] < cutoff) {
                carry = s;
            } else {
                out.push(s);
            }
        }
        if (carry && (out.length === 0 || out[0][0] > cutoff)) {
            out.unshift([cutoff, carry[1]]);
        }
        return out;
    }

    /** Historie všech tagů: { tag: [[ts, value], ...] } */
    getAll(now = Date.now()) {
        const out = {};
        for (const tag of this._buffers.keys()) out[tag] = this.get(tag, now);
        return out;
    }
}

module.exports = { RingBuffer, TagHistory };
