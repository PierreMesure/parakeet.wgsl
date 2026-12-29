var ie = class extends Error {
	constructor(e) {
		super(e), this.name = "WavFormatError";
	}
}, Gu = class {
	blob;
	size;
	reusableReadBufferBytes = 32e4;
	reusable = /* @__PURE__ */ new Uint8Array(32e4);
	consumeTail = Promise.resolve();
	constructor(e) {
		this.blob = e, this.size = e.size;
	}
	async read(e, t) {
		return Ya(e, t, this.size, "byte"), this.blob.slice(e, e + t).arrayBuffer();
	}
	consume(e, t, r) {
		Ya(e, t, this.size, "byte");
		const a = this.consumeTail.then(() => this.consumeUnlocked(e, t, r));
		return this.consumeTail = a.catch(() => {}), a;
	}
	async consumeUnlocked(e, t, r) {
		if (t === 0) return;
		const a = this.blob.slice(e, e + t).stream().getReader({ mode: "byob" });
		let n = 0, o;
		try {
			for (; n < t;) {
				const s = await a.read(this.reusable), i = s.value;
				if (s.done || i === void 0 || i.byteLength === 0) throw new ie(`short Blob read: expected ${t} bytes, got ${n}`);
				if (i.byteOffset !== 0 || i.buffer.byteLength !== this.reusableReadBufferBytes || i.byteLength > t - n) throw new ie("unexpected Blob BYOB backing-store behavior");
				r(i), n += i.byteLength, this.reusable = new Uint8Array(i.buffer);
			}
		} catch (s) {
			o = { error: s };
		}
		try {
			o === void 0 ? await a.cancel() : await a.cancel(o.error);
		} catch (s) {
			o ??= { error: s };
		}
		try {
			a.releaseLock();
		} catch (s) {
			o ??= { error: s };
		}
		if (this.reusable.byteLength === 0 && (this.reusable = /* @__PURE__ */ new Uint8Array(32e4)), o !== void 0) throw o.error;
	}
}, qu = class Bs {
	source;
	info;
	constructor(t, r) {
		this.source = t, this.info = r;
	}
	static async open(t) {
		const r = Vu(t) ? t : new Gu(t);
		return new Bs(r, await ju(r));
	}
	get sampleRate() {
		return this.info.sampleRate;
	}
	get sampleCount() {
		return this.info.sampleCount;
	}
	get reusableReadBufferBytes() {
		return to(this.source) ? this.source.reusableReadBufferBytes : 0;
	}
	async readSamplesInto(t, r, a = 0, n = r.length - a) {
		if (Ku(t, n), !Number.isSafeInteger(a) || a < 0) throw new RangeError("targetOffset must be a non-negative safe integer");
		if (a + n > r.length) throw new RangeError("target range exceeds the destination array");
		const o = Yu(t, n, this.info.sampleCount);
		if (o === 0) return 0;
		const s = this.info.dataOffset + t * 2;
		if (to(this.source)) return await Du(this.source, s, o, r, a), o;
		let i = 0;
		for (; i < o;) {
			const u = Math.min(16e4, o - i), l = u * 2, c = await this.source.read(s + i * 2, l);
			if (c.byteLength !== l) throw new ie(`short WAV read: expected ${l} bytes, got ${c.byteLength}`);
			zu(new Uint8Array(c), r, a + i), i += u;
		}
		return i;
	}
};
async function Du(e, t, r, a, n) {
	let o = 0, s;
	if (await e.consume(t, r * 2, (i) => {
		let u = 0;
		if (s !== void 0) {
			const d = s | i[0] << 8;
			a[n + o] = (d >= 32768 ? d - 65536 : d) / 32768, o += 1, s = void 0, u = 1;
		}
		const l = i.byteLength - (i.byteLength - u & 1), c = new DataView(i.buffer, i.byteOffset, i.byteLength);
		for (; u < l; u += 2) a[n + o] = c.getInt16(u, !0) / 32768, o += 1;
		u < i.byteLength && (s = i[u]);
	}), s !== void 0 || o !== r) throw new ie(`reusable WAV read decoded ${o}/${r} samples`);
}
function zu(e, t, r) {
	if ((e.byteLength & 1) !== 0) throw new ie("PCM16 byte range has an odd length");
	const a = new DataView(e.buffer, e.byteOffset, e.byteLength);
	for (let n = 0; n < e.byteLength; n += 2) t[r + n / 2] = a.getInt16(n, !0) / 32768;
}
async function ju(e) {
	if (!Number.isSafeInteger(e.size) || e.size < 12) throw new ie("WAV is too small to contain a RIFF header");
	const t = await Ba(e, 0, 12);
	if (Aa(t, 0) !== "RIFF" || Aa(t, 8) !== "WAVE") throw new ie("expected a RIFF/WAVE file");
	const r = t.getUint32(4, !0) + 8;
	if (r > e.size) throw new ie("RIFF container extends past EOF");
	const a = Math.min(e.size, r);
	let n, o, s, i = 12, u = 0;
	for (; i + 8 <= a;) {
		if (u += 1, u > 1e6) throw new ie("unreasonable number of RIFF chunks");
		const c = await Ba(e, i, 8), d = Aa(c, 0), h = c.getUint32(4, !0), f = i + 8;
		if (h > a - f) throw new ie(`WAV chunk ${d} extends past EOF`);
		if (d === "fmt ") {
			if (h < 16) throw new ie("WAV fmt chunk is shorter than 16 bytes");
			const _ = await Ba(e, f, 16);
			n = {
				audioFormat: _.getUint16(0, !0),
				channels: _.getUint16(2, !0),
				sampleRate: _.getUint32(4, !0),
				byteRate: _.getUint32(8, !0),
				blockAlign: _.getUint16(12, !0),
				bitsPerSample: _.getUint16(14, !0)
			};
		} else d === "data" && o === void 0 && (o = f, s = h);
		if (n !== void 0 && o !== void 0) break;
		const p = f + (h + (h & 1));
		if (!Number.isSafeInteger(p) || p <= i || p > a) throw new ie("invalid RIFF chunk size or padding");
		i = p;
	}
	if (n === void 0 || o === void 0 || s === void 0) throw new ie("WAV must contain fmt and data chunks");
	if (Hu(n), (s & 1) !== 0) throw new ie("PCM16 data chunk has an odd byte length");
	return {
		sampleRate: 16e3,
		channels: 1,
		bitsPerSample: 16,
		sampleCount: s / 2,
		dataOffset: o,
		dataByteLength: s
	};
}
function Hu(e) {
	if (e.audioFormat !== 1) throw new ie(`unsupported WAV encoding ${e.audioFormat}; expected integer PCM`);
	if (e.channels !== 1) throw new ie(`unsupported channel count ${e.channels}; expected mono`);
	if (e.sampleRate !== 16e3) throw new ie(`unsupported sample rate ${e.sampleRate}; expected 16000 Hz`);
	if (e.bitsPerSample !== 16) throw new ie(`unsupported bit depth ${e.bitsPerSample}; expected PCM16`);
	if (e.blockAlign !== 2) throw new ie(`invalid PCM16 block alignment ${e.blockAlign}`);
	if (e.byteRate !== 16e3 * 2) throw new ie(`invalid PCM16 byte rate ${e.byteRate}`);
}
async function Ba(e, t, r) {
	Ya(t, r, e.size, "byte");
	const a = await e.read(t, r);
	if (a.byteLength !== r) throw new ie(`short WAV read: expected ${r} bytes, got ${a.byteLength}`);
	return new DataView(a);
}
function Aa(e, t) {
	return String.fromCharCode(e.getUint8(t), e.getUint8(t + 1), e.getUint8(t + 2), e.getUint8(t + 3));
}
function Vu(e) {
	return "read" in e && typeof e.read == "function";
}
function to(e) {
	return "consume" in e && typeof e.consume == "function" && "reusableReadBufferBytes" in e && e.reusableReadBufferBytes === 32e4;
}
function Ya(e, t, r, a) {
	if (!Number.isSafeInteger(e) || e < 0) throw new RangeError(`${a} offset must be a non-negative safe integer`);
	if (!Number.isSafeInteger(t) || t < 0) throw new RangeError(`${a} length must be a non-negative safe integer`);
	if (e + t > r) throw new RangeError(`${a} range exceeds source size`);
}
function Ku(e, t) {
	if (!Number.isSafeInteger(e) || e < 0) throw new RangeError("startSample must be a non-negative safe integer");
	if (!Number.isSafeInteger(t) || t < 0) throw new RangeError("sampleCount must be a non-negative safe integer");
}
function Yu(e, t, r) {
	return e >= r ? 0 : Math.min(t, r - e);
}
const ro = Math.floor(24e4 / 1280), Vr = /* @__PURE__ */ new Map();
function Qu(e, t) {
	if (oo(t), e === void 0 || (oo(e), e.sampleCount !== t.sampleCount)) return 0;
	const r = t.startSample - e.startSample;
	if (r <= 0 || r >= t.sampleCount || r % 160 !== 0) return 0;
	const a = r / 160;
	return a < As(t.validSampleCount ?? t.sampleCount) ? a : 0;
}
function ao(e) {
	if (!Number.isSafeInteger(e) || e < 0) throw new RangeError("sampleCount must be a non-negative safe integer");
	return Math.floor(e / 160) + 1;
}
function As(e) {
	if (!Number.isSafeInteger(e) || e < 0) throw new RangeError("sampleCount must be a non-negative safe integer");
	return Math.floor(e / 160);
}
var Ju = class na {
	memoryStats;
	hopSamples;
	exports;
	input;
	output;
	rmsBits;
	activeBatch;
	constructor(t) {
		if (t._initialize(), t.parakeet_fbank_init() !== 1) throw new Error("failed to initialize Parakeet FBank Wasm");
		const r = t.parakeet_fbank_max_batch(), a = t.parakeet_fbank_max_samples(), n = t.parakeet_fbank_max_frames(), o = t.parakeet_fbank_bins(), s = t.parakeet_fbank_sample_rate(), i = t.parakeet_fbank_hop_length(), u = t.parakeet_fbank_rms_frame_samples(), l = t.parakeet_fbank_max_rms_frames();
		if (r !== 40 || a !== 24e4 || n !== 1501 || o !== 128 || s !== 16e3 || i !== 160 || u !== 1280 || l !== ro) throw new Error("Parakeet FBank Wasm constants do not match the TypeScript runtime");
		const c = a, d = n * o;
		this.input = no(t.memory, t.parakeet_fbank_input_ptr(), c, "input"), this.output = no(t.memory, t.parakeet_fbank_output_ptr(), d, "output"), this.rmsBits = tl(t.memory, t.parakeet_fbank_rms_bits_ptr(), l, "RMS-bit"), this.exports = t, this.hopSamples = i, this.memoryStats = {
			heapBytes: t.memory.buffer.byteLength,
			inputCapacitySamples: c,
			outputCapacityValues: d,
			maxBatchSize: r,
			maxInputSamples: a,
			maxFramesPerWindow: n,
			rmsFrameSamples: u,
			maxRmsFramesPerWindow: l
		};
	}
	static async create(t, r) {
		const a = await el(t, r);
		return r?.throwIfAborted(), na.fromInstance(await WebAssembly.instantiate(a, {}));
	}
	static async fromBytes(t) {
		const r = await WebAssembly.instantiate(t, {}), a = r instanceof WebAssembly.Instance ? r : r.instance;
		return na.fromInstance(a);
	}
	static fromInstance(t) {
		return new na(t.exports);
	}
	beginPreparedBatch(t, r) {
		if (this.validateShape(t, r), this.activeBatch !== void 0) throw new Error("Parakeet FBank batch is already active");
		const a = ao(r), n = this.requireExports().parakeet_fbank_begin_batch(t, r);
		if (n !== a) throw new Error(`Parakeet FBank Wasm failed to begin batch (${n}); expected ${a} frames`);
		return this.activeBatch = {
			batchSize: t,
			sampleCount: r,
			frameCount: n,
			nextBatchIndex: 0,
			lastReusedRawFrames: 0
		}, this.requireInput().subarray(0, r);
	}
	computePreparedItem(t, r = {}) {
		const a = this.requireActiveBatch();
		if (!Number.isSafeInteger(t) || t !== a.nextBatchIndex) throw new RangeError(`FBank item index must be ${a.nextBatchIndex}`);
		const n = r.validSampleCount ?? a.sampleCount;
		if (!Number.isSafeInteger(n) || n < 0 || n > a.sampleCount) throw new RangeError("validSampleCount must be in [0, sampleCount]");
		const o = As(n), s = r.reusableFrameShift ?? 0;
		if (!Number.isSafeInteger(s) || s < 0 || s !== 0 && s >= o) throw new RangeError("reusableFrameShift must be zero or below the valid frame count");
		const i = this.requireExports(), u = i.parakeet_fbank_compute_item(t, n, s);
		if (u !== a.frameCount) throw new Error(`Parakeet FBank Wasm failed item ${t} (${u}); expected ${a.frameCount} frames`);
		const l = i.parakeet_fbank_last_reused_frames(), c = l - a.lastReusedRawFrames;
		a.lastReusedRawFrames = l, a.nextBatchIndex += 1;
		const d = 128 * u;
		return {
			data: this.requireOutput().subarray(0, d),
			batchIndex: t,
			binCount: 128,
			frameCount: u,
			validFrameCount: o,
			reusedRawFrames: c,
			layout: "feature-frame"
		};
	}
	computeRmsBits(t, r) {
		const a = this.requireActiveBatch();
		if (!Number.isSafeInteger(t) || t < 0 || !Number.isSafeInteger(r) || r < 0 || r > ro || t + r * 1280 > a.sampleCount) throw new RangeError("RMS frame range must fit the active FBank PCM item");
		const n = this.requireExports().parakeet_fbank_compute_rms_bits(t, r);
		if (n !== r) throw new Error(`Parakeet FBank Wasm failed RMS range (${n}); expected ${r} frames`);
		return this.requireRmsBits().subarray(0, r);
	}
	finishPreparedBatch() {
		const t = this.requireActiveBatch();
		if (t.nextBatchIndex !== t.batchSize) throw new Error(`FBank batch has ${t.nextBatchIndex}/${t.batchSize} items`);
		const r = this.requireExports().parakeet_fbank_finish_batch();
		if (r !== t.frameCount) throw new Error(`Parakeet FBank Wasm failed to finish batch (${r})`);
		this.activeBatch = void 0;
	}
	compute(t, r = 0) {
		this.beginPreparedBatch(1, t.length).set(t);
		const a = this.computePreparedItem(0, { reusableFrameShift: r });
		return this.finishPreparedBatch(), a;
	}
	resetReuse() {
		this.requireExports().parakeet_fbank_reset_reuse(), this.activeBatch = void 0;
	}
	dispose() {
		this.exports !== void 0 && (this.exports.parakeet_fbank_dispose(), this.exports = void 0, this.input = void 0, this.output = void 0, this.rmsBits = void 0, this.activeBatch = void 0);
	}
	validateShape(t, r) {
		if (!Number.isSafeInteger(t) || t < 1 || t > this.memoryStats.maxBatchSize) throw new RangeError(`batchSize must be in [1, ${this.memoryStats.maxBatchSize}]`);
		if (!Number.isSafeInteger(r) || r < this.hopSamples || r > this.memoryStats.maxInputSamples) throw new RangeError(`sampleCount must be in [${this.hopSamples}, ${this.memoryStats.maxInputSamples}]`);
		if (ao(r) > this.memoryStats.maxFramesPerWindow) throw new RangeError(`sampleCount produces more than ${this.memoryStats.maxFramesPerWindow} frames`);
	}
	requireExports() {
		if (this.exports === void 0) throw new Error("ParakeetFbankWasm has been disposed");
		return this.exports;
	}
	requireInput() {
		if (this.input === void 0) throw new Error("ParakeetFbankWasm has been disposed");
		return this.input;
	}
	requireOutput() {
		if (this.output === void 0) throw new Error("ParakeetFbankWasm has been disposed");
		return this.output;
	}
	requireRmsBits() {
		if (this.rmsBits === void 0) throw new Error("ParakeetFbankWasm has been disposed");
		return this.rmsBits;
	}
	requireActiveBatch() {
		if (this.requireExports(), this.activeBatch === void 0) throw new Error("Parakeet FBank batch is not active");
		return this.activeBatch;
	}
};
function el(e, t) {
	const r = String(e), a = Vr.get(r);
	if (a !== void 0) return a;
	const n = fetch(r, t === void 0 ? void 0 : { signal: t }).then(async (o) => {
		if (!o.ok) throw new Error(`HTTP ${o.status} fetching Parakeet FBank Wasm`);
		try {
			return await WebAssembly.compileStreaming(o.clone());
		} catch {
			return t?.throwIfAborted(), WebAssembly.compile(await o.arrayBuffer());
		}
	});
	return Vr.set(r, n), n.catch(() => {
		Vr.get(r) === n && Vr.delete(r);
	}), n;
}
function no(e, t, r, a) {
	return Ts(e, t, r, Float32Array.BYTES_PER_ELEMENT, a), new Float32Array(e.buffer, t, r);
}
function tl(e, t, r, a) {
	return Ts(e, t, r, Uint32Array.BYTES_PER_ELEMENT, a), new Uint32Array(e.buffer, t, r);
}
function Ts(e, t, r, a, n) {
	if (!Number.isSafeInteger(t) || t < 0 || t % a) throw new Error(`unaligned Parakeet FBank Wasm ${n} pointer`);
	const o = t + r * a;
	if (!Number.isSafeInteger(r) || r < 0 || o > e.buffer.byteLength) throw new Error(`Parakeet FBank Wasm ${n} arena is outside memory`);
}
function oo(e) {
	if (!Number.isSafeInteger(e.startSample) || e.startSample < 0) throw new RangeError("FBank window startSample must be a non-negative safe integer");
	if (!Number.isSafeInteger(e.sampleCount) || e.sampleCount < 1) throw new RangeError("FBank window sampleCount must be a positive safe integer");
	if (e.validSampleCount !== void 0 && (!Number.isSafeInteger(e.validSampleCount) || e.validSampleCount < 0 || e.validSampleCount > e.sampleCount)) throw new RangeError("FBank window validSampleCount must be in [0, sampleCount]");
}
const rl = new Uint32Array([
	1779033703,
	3144134277,
	1013904242,
	2773480762,
	1359893119,
	2600822924,
	528734635,
	1541459225
]), al = new Uint32Array([
	1116352408,
	1899447441,
	3049323471,
	3921009573,
	961987163,
	1508970993,
	2453635748,
	2870763221,
	3624381080,
	310598401,
	607225278,
	1426881987,
	1925078388,
	2162078206,
	2614888103,
	3248222580,
	3835390401,
	4022224774,
	264347078,
	604807628,
	770255983,
	1249150122,
	1555081692,
	1996064986,
	2554220882,
	2821834349,
	2952996808,
	3210313671,
	3336571891,
	3584528711,
	113926993,
	338241895,
	666307205,
	773529912,
	1294757372,
	1396182291,
	1695183700,
	1986661051,
	2177026350,
	2456956037,
	2730485921,
	2820302411,
	3259730800,
	3345764771,
	3516065817,
	3600352804,
	4094571909,
	275423344,
	430227734,
	506948616,
	659060556,
	883997877,
	958139571,
	1322822218,
	1537002063,
	1747873779,
	1955562222,
	2024104815,
	2227730452,
	2361852424,
	2428436474,
	2756734187,
	3204031479,
	3329325298
]), cr = 64;
var Mr = class {
	state = rl.slice();
	pending = new Uint8Array(cr);
	schedule = /* @__PURE__ */ new Uint32Array(64);
	pendingBytes = 0;
	totalBytes = 0;
	finished = !1;
	update(e) {
		if (this.finished) throw new Error("SHA-256 digest has already been finalized");
		if (e.byteLength === 0) return this;
		if (this.totalBytes += e.byteLength, !Number.isSafeInteger(this.totalBytes)) throw new RangeError("SHA-256 input is too large");
		let t = 0;
		if (this.pendingBytes > 0) {
			const r = Math.min(cr - this.pendingBytes, e.byteLength);
			this.pending.set(e.subarray(0, r), this.pendingBytes), this.pendingBytes += r, t += r, this.pendingBytes === cr && (this.compress(this.pending, 0), this.pendingBytes = 0);
		}
		for (; t + cr <= e.byteLength;) this.compress(e, t), t += cr;
		if (t < e.byteLength) {
			const r = e.subarray(t);
			this.pending.set(r), this.pendingBytes = r.byteLength;
		}
		return this;
	}
	digestHex() {
		if (this.finished) throw new Error("SHA-256 digest has already been finalized");
		this.finished = !0, this.pending[this.pendingBytes] = 128, this.pending.fill(0, this.pendingBytes + 1), this.pendingBytes >= 56 && (this.compress(this.pending, 0), this.pending.fill(0));
		const e = this.totalBytes * 8, t = new DataView(this.pending.buffer);
		t.setUint32(56, Math.floor(e / 4294967296), !1), t.setUint32(60, e >>> 0, !1), this.compress(this.pending, 0);
		let r = "";
		for (const a of this.state) r += a.toString(16).padStart(8, "0");
		return r;
	}
	compress(e, t) {
		const r = this.schedule;
		for (let d = 0; d < 16; d += 1) {
			const h = t + d * 4;
			r[d] = (e[h] << 24 | e[h + 1] << 16 | e[h + 2] << 8 | e[h + 3]) >>> 0;
		}
		for (let d = 16; d < 64; d += 1) {
			const h = r[d - 15], f = r[d - 2], p = Ve(h, 7) ^ Ve(h, 18) ^ h >>> 3, _ = Ve(f, 17) ^ Ve(f, 19) ^ f >>> 10;
			r[d] = r[d - 16] + p + r[d - 7] + _ >>> 0;
		}
		let a = this.state[0], n = this.state[1], o = this.state[2], s = this.state[3], i = this.state[4], u = this.state[5], l = this.state[6], c = this.state[7];
		for (let d = 0; d < 64; d += 1) {
			const h = Ve(i, 6) ^ Ve(i, 11) ^ Ve(i, 25), f = i & u ^ ~i & l, p = c + h + f + al[d] + r[d] >>> 0, _ = (Ve(a, 2) ^ Ve(a, 13) ^ Ve(a, 22)) + (a & n ^ a & o ^ n & o) >>> 0;
			c = l, l = u, u = i, i = s + p >>> 0, s = o, o = n, n = a, a = p + _ >>> 0;
		}
		this.state[0] = this.state[0] + a >>> 0, this.state[1] = this.state[1] + n >>> 0, this.state[2] = this.state[2] + o >>> 0, this.state[3] = this.state[3] + s >>> 0, this.state[4] = this.state[4] + i >>> 0, this.state[5] = this.state[5] + u >>> 0, this.state[6] = this.state[6] + l >>> 0, this.state[7] = this.state[7] + c >>> 0;
	}
};
function Ve(e, t) {
	return (e >>> t | e << 32 - t) >>> 0;
}
const nl = "parakeet-webgpu-v1", ol = "parakeet-webgpu-fp32-v1", Ls = "mixed-palette5-o-proj-palette6-fp16-lut", Ms = "mixed-palette5-o-proj-palette6-fp32-lut", Cs = "11a359db3d050fd82b002c745b24a5280f3ff13a76834b548df671c95c786c65", Is = "28dee836aefc2bfb01236fda6d10e1df7447724d2489040168549999ea267b1b", sl = Object.freeze({
	byteLength: 405252493,
	sha256: "edecfed86c5affa8de2a997122c1f360769434391a68cb2af1262cb535b43d3e"
}), il = Object.freeze({
	byteLength: 440706373,
	sha256: "46d0b9b800763b4b5b5662b4de7456bdbb6ba2e805dedb7d23820ff5020b85dd"
}), ul = 4096, ll = "ae9ad07059c7c739ffaf932226a8fe64ae2620b0", cl = "parakeet-tdt-0.6b-v2.nemo", dl = 2472222720, hl = "d99e39955c9d3d0350d8fb7c75e40c64a2b2eaeb003883d7c941fd2e8747b28c", fl = "model_weights.ckpt", pl = 2471920514, _l = "fb1cbe2765fb80c02c0f874b6ea2c2bd24048c3618c092584fd086c6366e48a9", so = {
	name: "model.safetensors",
	byteLength: 1254184447,
	sha256: "4869f5b09d60ffa38534d5bac737b8b419c841fbf432bd4d578426c3a4303a40"
}, yt = {
	source: {
		repository: "KlangAI/pianissimo-sv-mlx",
		revision: "e4c01160a59e3a869ac2af8a55cb2728891da39f",
		archive: so,
		weights: so,
		license: "CC-BY-4.0"
	},
	manifest: {
		byteLength: 176373,
		sha256: "5e7cab2603fceabfef7e33c30362eb35f50ae715fbe7bd4d5a4260d9563c7912"
	},
	bundle: {
		byteLength: 423729648,
		sha256: "2a79265b88073546a813d873db6f6b283f6f732926a91b1fd556db4f05a25719"
	},
	head: {
		vocabularySize: 8193,
		blankTokenId: 8192,
		jointOutputSize: 8198,
		jointStorageOutputSize: 8200
	},
	decoderShardBytes: 35377920
};
function Xa(e) {
	return e.format === "parakeet-webgpu-v1" ? "fp16" : "fp32";
}
function ml(e) {
	return e === "fp16" ? Cs : Is;
}
function gl(e, t = !1) {
	if (!Rt(e) || e.format !== "parakeet-webgpu-v1" && e.format !== "parakeet-webgpu-fp32-v1") throw new Error(`Expected ${nl} or ${ol} model manifest`);
	const r = e.format === "parakeet-webgpu-v1" ? Ls : Ms, a = e.source, n = t ? yt.source : {
		repository: "nvidia/parakeet-tdt-0.6b-v2",
		revision: ll,
		archive: {
			name: cl,
			byteLength: dl,
			sha256: hl
		},
		weights: {
			name: fl,
			byteLength: pl,
			sha256: _l
		}
	};
	if (t && e.format !== "parakeet-webgpu-v1" || !Rt(a) || a.repository !== n.repository || a.revision !== n.revision || a.license !== "CC-BY-4.0" || !io(a.archive, n.archive) || !io(a.weights, n.weights)) throw new Error("Invalid Parakeet source metadata");
	if (!Rt(e.config)) throw new Error("Invalid Parakeet model config");
	if (bl(e.config, r, t), !Array.isArray(e.files) || !Rt(e.tensors)) throw new Error("Invalid Parakeet package tables");
	for (const s of e.files) if (!Rt(s) || typeof s.name != "string" || !Za(s.byteLength) || typeof s.sha256 != "string" || !/^[0-9a-f]{64}$/.test(s.sha256)) throw new Error("Invalid Parakeet file record");
	const o = new Set(e.files.map((s) => s.name));
	for (const [s, i] of Object.entries(e.tensors)) if (!Rt(i) || typeof i.shard != "string" || !o.has(i.shard) || !wl(i.byteOffset) || i.byteOffset % 256 !== 0 || !Za(i.byteLength) || i.dtype !== "float16" && i.dtype !== "float32" && i.dtype !== "uint32" || e.format === "parakeet-webgpu-fp32-v1" && i.dtype === "float16" || !uo(i.logicalShape) || !uo(i.storageShape) || typeof i.layout != "string") throw new Error(`Invalid packed tensor ${s}`);
	return e;
}
function io(e, t) {
	return Rt(e) && e.name === t.name && e.byteLength === t.byteLength && e.sha256 === t.sha256;
}
function bl(e, t, r) {
	const a = {
		sampleRate: 16e3,
		windowSamples: 24e4,
		windowSeconds: 15,
		windowOverlapSeconds: 2,
		featureBins: 128,
		fftSize: 512,
		windowSize: 400,
		hopSize: 160,
		preemphasis: .97,
		logZeroGuard: 5.960464477539063e-8,
		normalizationEpsilon: 1e-5,
		subsamplingFactor: 8,
		encoderLayers: 24,
		encoderHiddenSize: 1024,
		attentionHeads: 8,
		attentionHeadSize: 128,
		convolutionKernelSize: 9,
		decoderHiddenSize: 640,
		decoderLayers: 2,
		...r ? yt.head : {
			vocabularySize: 1025,
			blankTokenId: 1024,
			jointOutputSize: 1030,
			jointStorageOutputSize: 1032
		},
		maxSymbolsPerStep: 10
	};
	for (const [n, o] of Object.entries(a)) if (e[n] !== o) throw new Error(`Unsupported Parakeet config ${n}=${String(e[n])}`);
	if (!Array.isArray(e.durations) || e.durations.join(",") !== "0,1,2,3,4") throw new Error("Unsupported TDT duration table");
	if (e.encoderWeightFormat !== t || e.intermediateSize !== 4096) throw new Error("Unsupported Parakeet fixed encoder package contract");
}
function Rt(e) {
	return typeof e == "object" && e !== null;
}
function Za(e) {
	return Number.isSafeInteger(e) && e > 0;
}
function wl(e) {
	return Number.isSafeInteger(e) && e >= 0;
}
function uo(e) {
	return Array.isArray(e) && e.every(Za);
}
const yl = 128 * 1024 * 1024;
const xs = 405063936, Os = 404930560, Sl = 16999168, El = 440517632, vl = 440384256, kl = 33558528, De = "k-by-output-row-major-f16", at = "n256-k32-tile-major-f16", ze = "k-by-output-row-major-f32", nt = "n128-k32-tile-major-f32";
const Ta = {
	precision: "fp16",
	paletteDtype: "float16",
	paletteElementBytes: 2,
	packedDownloadBytes: xs,
	retainedRuntimeBytes: Os,
	decoderShardBytes: Sl,
	encoderLayerShardBytes: 16050176,
	subsamplingShardBytes: 2727168
}, Pl = {
	precision: "fp32",
	paletteDtype: "float32",
	paletteElementBytes: 4,
	packedDownloadBytes: El,
	retainedRuntimeBytes: vl,
	decoderShardBytes: kl,
	encoderLayerShardBytes: 16836864,
	subsamplingShardBytes: 2740992
}, lo = /* @__PURE__ */ new Set(["preprocessor.window", "preprocessor.mel_filters"]), La = /* @__PURE__ */ new Set([
	"encoder.subsampling.layers.3.weight",
	"encoder.subsampling.layers.6.weight",
	"encoder.subsampling.linear.weight",
	"encoder_projector.weight"
]), Fs = "output-group-by-palette-lut";
function Ns(e) {
	const t = $l(e), r = e.files.filter((g) => g.name.endsWith(".bin")), a = new Map(r.map((g) => [g.name, g])), n = new Map(r.filter((g) => g.name !== "preprocessor.bin").map((g) => [g.name, {
		id: Tl(g.name),
		label: `parakeet-source-${g.name}`,
		cursor: g.byteLength,
		tensorCount: 0
	}])), o = /* @__PURE__ */ new Map(), s = [], i = /* @__PURE__ */ new Set();
	let u = 0;
	for (const [g, y] of Object.entries(e.tensors).sort(([B], [k]) => B.localeCompare(k))) {
		if (po(g, y, a), Bl(g, y, t), lo.has(g)) {
			if (y.shard !== "preprocessor.bin") throw new Error(`${g} must remain sourced from preprocessor.bin`);
			u += 1;
			continue;
		}
		const B = n.get(y.shard);
		if (B === void 0) throw new Error(`${g} cannot use GPU-unresident ${y.shard}`);
		const k = Ae(y.layout);
		if (k !== void 0) {
			const O = `${g}.palette`, A = e.tensors[O];
			if (A === void 0) throw new Error(`${g} is missing ${O}`);
			po(O, A, a), Al(g, y, O, A, k, t);
			const P = ho(g, y, B);
			fo(o, P), s.push(P), i.add(O);
			continue;
		}
		fo(o, ho(g, y, B));
	}
	const l = Object.entries(e.tensors).filter(([, g]) => g.layout === Fs).map(([g]) => g).filter((g) => !i.has(g));
	if (l.length > 0) throw new Error("Unowned palette LUT tensors: " + l.join(","));
	if (u !== lo.size) throw new Error("The package must contain exactly two Wasm-owned preprocessor tensors");
	Ml(n, s, t);
	const c = mo([...n.values()].map((g) => br(g.cursor)));
	if (c !== t.retainedRuntimeBytes) throw new Error(`Retained ${t.precision} runtime package changed: ${c} bytes`);
	const d = o.size;
	if (d !== 795) throw new Error(`Retained runtime tensor count changed: ${d}`);
	const h = [...n.values()].map(Cl);
	for (const g of h) Il(g);
	const f = [...r].sort(Ol).map((g) => {
		if (g.name === "preprocessor.bin") return {
			file: g,
			hashOnly: !0
		};
		const y = n.get(g.name);
		if (y === void 0) throw new Error(`${g.name} has no resident source buffer`);
		return {
			file: g,
			runtimeBufferId: y.id,
			hashOnly: !1
		};
	});
	Fl(f, h);
	const p = mo(r.map((g) => g.byteLength)), _ = 0, b = c + _, w = {
		packedDownloadBytes: p,
		retainedRuntimeBytes: c,
		expandedRuntimeBytes: _,
		runtimeGpuBytes: b,
		largestRuntimeShardBytes: Math.max(...f.filter((g) => !g.hashOnly).map((g) => g.file.byteLength)),
		loaderPeakGpuBytes: b,
		runtimeBufferCount: h.length
	};
	return xl(w, t), {
		buffers: h,
		tensors: o,
		shards: f,
		memory: w
	};
}
function $l(e) {
	if (Xa(e) === "fp16") {
		if (e.source.repository === yt.source.repository) {
			const t = yt.decoderShardBytes - Ta.decoderShardBytes;
			return {
				...Ta,
				decoderShardBytes: yt.decoderShardBytes,
				packedDownloadBytes: xs + t,
				retainedRuntimeBytes: Os + t
			};
		}
		return Ta;
	}
	return Pl;
}
function Ae(e) {
	if (e === "k-by-output-row-major-palette5-lsb-u32") return 5;
	if (e === "k-by-output-row-major-palette6-lsb-u32") return 6;
}
function br(e) {
	if (!Number.isSafeInteger(e) || e < 0) throw new RangeError("Runtime tensor offset must be nonnegative");
	return Math.ceil(e / 256) * 256;
}
function Rl(e, t) {
	return Us(e, t, 256);
}
function co(e, t) {
	return Us(e, t, 128);
}
function Us(e, t, r) {
	if (!Number.isSafeInteger(e) || e <= 0 || e % 32 !== 0 || !Number.isSafeInteger(t) || t <= 0 || t % r !== 0) throw new RangeError(`Tile-major runtime weights require K%32=0 and N%${r}=0`);
	return [
		t / r,
		e / 32,
		32,
		r
	];
}
function ho(e, t, r) {
	return Ll(e, t), r.tensorCount += 1, {
		name: e,
		sourceRecord: t,
		runtimeRecord: {
			bufferId: r.id,
			byteOffset: t.byteOffset,
			byteLength: t.byteLength,
			dtype: t.dtype,
			logicalShape: t.logicalShape,
			storageShape: t.storageShape,
			layout: t.layout
		}
	};
}
function Bl(e, t, r) {
	if (r.precision === "fp32" && t.dtype === "float16") throw new Error(`${e} cannot retain float16 storage in the FP32 package`);
}
function Al(e, t, r, a, n, o) {
	if (t.dtype !== "uint32" || t.logicalShape.length !== 2) throw new Error(`${e} has invalid palette indices`);
	const s = t.logicalShape[0], i = t.logicalShape[1], u = n === 5 ? 32 : 16, l = n === 5 ? 5 : 3, c = s * i;
	if (!Number.isSafeInteger(c) || i % u !== 0 || c % u !== 0) throw new Error(`${e} has unaligned palette codes`);
	const d = c / u;
	if (t.storageShape.join(",") !== `${d},${l}` || t.byteLength !== d * l * 4) throw new Error(`${e} has invalid packed palette storage`);
	const h = 1 << n;
	if (a.shard !== t.shard || a.dtype !== o.paletteDtype || a.layout !== Fs || a.logicalShape.length !== 2 || a.logicalShape[1] !== h || a.storageShape.join(",") !== a.logicalShape.join(",")) throw new Error(`${r} has invalid palette storage`);
	const f = a.logicalShape[0], p = i / f;
	if (i % f !== 0 || p % u !== 0 || a.byteLength !== f * h * o.paletteElementBytes) throw new Error(`${r} does not partition output columns`);
	return p;
}
function Tl(e) {
	return `source-shard-${e}`;
}
function fo(e, t) {
	if (e.has(t.name)) throw new Error(`Duplicate runtime tensor ${t.name}`);
	e.set(t.name, t);
}
function po(e, t, r) {
	const a = r.get(t.shard);
	if (a === void 0) throw new Error(`${e} is not stored in a binary shard`);
	if (t.byteOffset % 256 !== 0 || t.byteLength % 4 !== 0 || t.byteOffset + t.byteLength > a.byteLength) throw new Error(`${e} exceeds its aligned source shard`);
}
function Ll(e, t) {
	if (t.byteOffset % 4 !== 0 || t.byteLength % 4 !== 0) throw new Error(`${e} cannot be copied as GPU words`);
}
function Ml(e, t, r) {
	if (e.size !== 26) throw new Error(`Resident source shard count changed: ${e.size}`);
	const a = e.get("decoder.bin"), n = e.get("encoder-subsampling.bin");
	if (a === void 0 || br(a.cursor) !== r.decoderShardBytes || n === void 0 || br(n.cursor) !== r.subsamplingShardBytes) throw new Error(`Resident ${r.precision} common-source shard inventory changed`);
	for (let l = 0; l < 24; l += 1) {
		const c = `encoder-layer-${String(l).padStart(2, "0")}.bin`, d = e.get(c);
		if (d === void 0 || br(d.cursor) !== r.encoderLayerShardBytes) throw new Error(`Resident ${r.precision} encoder-layer shard inventory changed: ${c}`);
	}
	if (t.length !== 196 || t.some((l) => Ae(l.runtimeRecord.layout) === void 0 || l.runtimeRecord.dtype !== "uint32" || (l.name.startsWith("encoder.layers.") ? !l.runtimeRecord.bufferId.startsWith("source-shard-encoder-layer-") : !La.has(l.name)))) throw new Error("Packed encoder-layer matrix inventory changed: " + t.length);
	const o = t.filter((l) => Ae(l.runtimeRecord.layout) === 5).length, s = t.length - o;
	if (o !== 172 || s !== 24) throw new Error(`Packed palette topology changed: ${o} palette5, ${s} palette6`);
	const i = new Array(24).fill(0);
	for (const l of t) {
		if (La.has(l.name)) continue;
		const c = l.name.match(/^encoder\.layers\.(\d+)\./);
		if (c === null) throw new Error(`Packed matrix ${l.name} has no encoder layer`);
		const d = Number(c[1]);
		if (i[d] === void 0) throw new Error(`Packed matrix ${l.name} has invalid encoder layer`);
		i[d] += 1;
	}
	if (i.some((l) => l !== 8)) throw new Error(`Packed encoder layer inventories changed: ${i.join(",")}`);
	const u = t.filter((l) => La.has(l.name));
	if (u.length !== 4) throw new Error(`Common packed matrix inventory changed: ${u.length}`);
}
function Cl(e) {
	return {
		id: e.id,
		label: e.label,
		byteLength: br(e.cursor),
		tensorCount: e.tensorCount
	};
}
function Il(e) {
	if (e.byteLength <= 0 || e.byteLength > 134217728) throw new Error(`${e.id} exceeds the fixed 128 MiB runtime-buffer boundary`);
}
function xl(e, t) {
	const r = {
		packedDownloadBytes: t.packedDownloadBytes,
		retainedRuntimeBytes: t.retainedRuntimeBytes,
		expandedRuntimeBytes: 0,
		runtimeGpuBytes: t.retainedRuntimeBytes,
		largestRuntimeShardBytes: t.decoderShardBytes,
		loaderPeakGpuBytes: t.retainedRuntimeBytes,
		runtimeBufferCount: 26
	};
	for (const [a, n] of Object.entries(r)) if (e[a] !== n) throw new Error(`Runtime ${t.precision} package memory ${a} changed: ` + String(e[a]));
}
function Ol(e, t) {
	return _o(e.name) - _o(t.name) || e.name.localeCompare(t.name);
}
function _o(e) {
	return e === "decoder.bin" ? 0 : e === "encoder-subsampling.bin" ? 1 : /^encoder-layer-\d{2}\.bin$/.test(e) ? 2 : 3;
}
function Fl(e, t) {
	const r = new Map(t.map((o) => [o.id, o])), a = /* @__PURE__ */ new Set();
	let n = 0;
	for (const o of e) {
		if (o.hashOnly) {
			if (n += 1, o.file.name !== "preprocessor.bin") throw new Error(`${o.file.name} cannot be a hash-only runtime shard`);
			continue;
		}
		const s = r.get(o.runtimeBufferId);
		if (s === void 0 || s.byteLength !== o.file.byteLength || a.has(o.runtimeBufferId)) throw new Error(`${o.file.name} is not a unique whole runtime shard`);
		a.add(o.runtimeBufferId);
	}
	if (n !== 1 || a.size !== 26 || a.size !== t.length) throw new Error("The fixed package must contain one hash-only preprocessor shard and 26 whole runtime shards");
}
function mo(e) {
	return e.reduce((t, r) => t + r, 0);
}
var Nl = class Ws {
	buffers;
	memory;
	precision;
	manifestUrl;
	manifestSha256;
	manifestListedBytes;
	manifestValue;
	tokenizerValue;
	tensorPlans;
	destroyed = !1;
	constructor(t, r, a, n, o, s) {
		this.buffers = a, this.manifestValue = t, this.tokenizerValue = n, this.tensorPlans = r, this.memory = o, this.precision = Xa(t), this.manifestUrl = s.manifestUrl, this.manifestSha256 = s.manifestSha256, this.manifestListedBytes = t.files.reduce((i, u) => i + u.byteLength, 0);
	}
	get manifest() {
		if (this.manifestValue === void 0) throw new Error("Parakeet model initialization metadata was released");
		return this.manifestValue;
	}
	get tokenizer() {
		if (this.tokenizerValue === void 0) throw new Error("Parakeet tokenizer metadata was released");
		return this.tokenizerValue;
	}
	static async load(t, r, a) {
		const n = a.fetch ?? fetch, o = a.signal === void 0 ? void 0 : { signal: a.signal };
		St(a.signal), a.onProgress?.({
			phase: "manifest",
			loadedBytes: 0,
			totalBytes: 0
		});
		const s = await n(r, o);
		if (!s.ok) throw new Error(`Model manifest request failed (${s.status} ${s.statusText})`);
		const i = new Uint8Array(await s.arrayBuffer()), u = new Mr().update(i).digestHex();
		if (u !== (a.pianissimoSv ? yt.manifest.sha256 : ml(a.expectedPrecision))) throw new Error(`Selected ${a.expectedPrecision} model manifest SHA-256 changed: ${u}`);
		const l = gl(JSON.parse(new TextDecoder().decode(i)), a.pianissimoSv), c = Xa(l);
		if (c !== a.expectedPrecision) throw new Error(`Selected ${a.expectedPrecision} execution but received a ${c} model package`);
		await a.onManifest?.(l), St(a.signal);
		const d = Ns(l);
		Wl(t, d);
		const h = await Gs(t, r, l, d, n, o, a);
		return new Ws(l, d.tensors, h.buffers, h.tokenizer, d.memory, {
			manifestUrl: r,
			manifestSha256: u
		});
	}
	tensor(t) {
		if (this.destroyed) throw new Error("Parakeet model package was destroyed");
		const r = this.tensorPlans?.get(t);
		if (r === void 0) throw this.tensorPlans === void 0 ? /* @__PURE__ */ new Error("Parakeet tensor metadata was released") : /* @__PURE__ */ new Error(`Unknown runtime tensor ${t}`);
		const a = r.runtimeRecord, n = this.buffers.get(a.bufferId);
		if (n === void 0) throw new Error(`Runtime buffer ${a.bufferId} is not resident`);
		return {
			sourceRecord: r.sourceRecord,
			runtimeRecord: a,
			buffer: n,
			binding: {
				buffer: n,
				offset: a.byteOffset,
				size: a.byteLength
			}
		};
	}
	releaseInitializationMetadata() {
		if (this.destroyed) throw new Error("Parakeet model package was destroyed");
		this.manifestValue = void 0, this.tokenizerValue = void 0, this.tensorPlans = void 0;
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.manifestValue = void 0, this.tokenizerValue = void 0, this.tensorPlans = void 0, Ds(this.buffers.values()), this.buffers.clear());
	}
};
async function Gs(e, t, r, a, n, o, s) {
	const i = /* @__PURE__ */ new Map(), u = s.onProgress;
	let l = 0;
	try {
		for (const p of a.shards) {
			St(s.signal);
			const _ = await n(go(p.file.name, t), o);
			if (!_.ok) throw new Error(`Model shard ${p.file.name} failed (${_.status} ${_.statusText})`);
			const b = u === void 0 ? void 0 : (w) => {
				u({
					phase: "weights",
					file: p.file.name,
					loadedBytes: l + w,
					totalBytes: a.memory.packedDownloadBytes
				});
			};
			if (p.hashOnly) await Sn(e, _, p.file, void 0, s.signal, b);
			else {
				const w = await qs(e, _, p, s.signal, b);
				if (i.has(p.runtimeBufferId)) throw w.destroy(), /* @__PURE__ */ new Error(`Runtime buffer ${p.runtimeBufferId} was already allocated`);
				i.set(p.runtimeBufferId, w);
			}
			l += p.file.byteLength;
		}
		ql(a, i);
		const c = Dl(r, "tokenizer.json");
		u?.({
			phase: "tokenizer",
			loadedBytes: 0,
			totalBytes: c.byteLength
		});
		const d = await n(go(c.name, t), o);
		if (!d.ok) throw new Error(`Tokenizer request failed (${d.status})`);
		const h = new Uint8Array(await d.arrayBuffer());
		if (St(s.signal), h.byteLength !== c.byteLength || new Mr().update(h).digestHex() !== c.sha256) throw new Error("Tokenizer integrity validation failed");
		const f = JSON.parse(new TextDecoder().decode(h));
		return u?.({
			phase: "ready",
			loadedBytes: a.memory.packedDownloadBytes,
			totalBytes: a.memory.packedDownloadBytes
		}), {
			buffers: i,
			tokenizer: f
		};
	} catch (c) {
		throw Ds(i.values()), c;
	}
}
async function qs(e, t, r, a, n) {
	const o = await Ul(e, {
		label: `parakeet-source-${r.file.name}`,
		size: r.file.byteLength,
		usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
	}, `${r.file.name} runtime allocation`);
	let s = !1;
	try {
		return await Sn(e, t, r.file, o, a, n), St(a), await e.queue.onSubmittedWorkDone(), St(a), s = !0, o;
	} finally {
		s || o.destroy();
	}
}
async function Sn(e, t, r, a, n, o) {
	const s = t.headers.get("content-length");
	if (s !== null && Number(s) !== r.byteLength) throw new Error(`${r.name} Content-Length does not match manifest`);
	if (t.body === null) throw new Error(`${r.name} is not streamable`);
	const i = t.body.getReader(), u = new Mr();
	let l = 0, c = 0, d = /* @__PURE__ */ new Uint8Array(0), h = 0;
	const f = () => {
		i.cancel(n?.reason).catch(() => {});
	};
	n?.addEventListener("abort", f, { once: !0 });
	try {
		for (;;) {
			St(n);
			const p = await i.read();
			if (St(n), p.done) break;
			const _ = p.value;
			if (l + _.byteLength > r.byteLength) throw new Error(`${r.name} exceeds declared size`);
			if (u.update(_), a !== void 0) {
				let b = 0;
				if (d.byteLength > 0) {
					const g = 4 - d.byteLength;
					if (_.byteLength < g) {
						const B = new Uint8Array(d.byteLength + _.byteLength);
						B.set(d), B.set(_, d.byteLength), d = B, l += _.byteLength;
						continue;
					}
					const y = /* @__PURE__ */ new Uint8Array(4);
					y.set(d), y.set(_.subarray(0, g), d.byteLength), e.queue.writeBuffer(a, c, y), c += 4, b = g, d = /* @__PURE__ */ new Uint8Array(0);
				}
				const w = _.byteLength - b & -4;
				w > 0 && (e.queue.writeBuffer(a, c, _.subarray(b, b + w)), c += w, b += w), b < _.byteLength && (d = _.slice(b));
			}
			l += _.byteLength, o !== void 0 && l - h >= 1024 * 1024 && (h = l, o(l));
		}
		if (l !== r.byteLength || a !== void 0 && (c !== r.byteLength || d.byteLength !== 0)) throw new Error(`${r.name} ended before its aligned declared length`);
		if (u.digestHex() !== r.sha256) throw new Error(`${r.name} SHA-256 validation failed`);
		o?.(l);
	} catch (p) {
		throw i.cancel(p).catch(() => {}), p;
	} finally {
		n?.removeEventListener("abort", f), i.releaseLock();
	}
}
async function Ul(e, t, r) {
	e.pushErrorScope("out-of-memory"), e.pushErrorScope("validation");
	let a = !0, n;
	try {
		n = e.createBuffer(t);
		const o = e.popErrorScope(), s = e.popErrorScope();
		a = !1;
		const [i, u] = await Promise.allSettled([o, s]);
		if (i.status === "rejected") throw i.reason;
		if (u.status === "rejected") throw u.reason;
		if (i.value !== null) throw new Error(`${r} failed validation: ` + i.value.message);
		if (u.value !== null) throw new Error(`${r} exhausted GPU memory: ` + u.value.message);
		return n;
	} catch (o) {
		throw a && (await e.popErrorScope().catch(() => null), await e.popErrorScope().catch(() => null), a = !1), n?.destroy(), o;
	}
}
function Wl(e, t) {
	for (const r of t.buffers) if (r.byteLength > e.limits.maxBufferSize || r.byteLength > e.limits.maxStorageBufferBindingSize) throw new Error(`${r.id} (${r.byteLength} bytes) exceeds this WebGPU device's limits`);
	for (const r of t.shards) if (!r.hashOnly && (r.file.byteLength > e.limits.maxBufferSize || r.file.byteLength > e.limits.maxStorageBufferBindingSize)) throw new Error(`${r.file.name} runtime shard exceeds this WebGPU device's limits`);
}
function Gl(e, t) {
	const r = e.get(t);
	if (r === void 0) throw new Error(`Runtime buffer ${t} was not allocated`);
	return r;
}
function ql(e, t) {
	if (t.size !== e.buffers.length) throw new Error(`Runtime loader materialized ${t.size} of ${e.buffers.length} buffers`);
	for (const r of e.buffers) Gl(t, r.id);
}
function Ds(e) {
	for (const t of new Set(e)) t.destroy();
}
function St(e) {
	e?.throwIfAborted();
}
function Dl(e, t) {
	const r = e.files.find((a) => a.name === t);
	if (r === void 0) throw new Error(`Model package is missing ${t}`);
	return r;
}
function go(e, t) {
	const r = new URL(t, globalThis.location?.href ?? "http://localhost/");
	return new URL(e, r).href;
}
Object.freeze({
	loadRuntimeAssets: Gs,
	loadRuntimeShard: qs,
	streamAndValidateShard: Sn
});
var Jt = class extends Error {
	url;
	phase;
	attempt;
	status;
	retryAfterMs;
	retryable;
	detail;
	constructor(e) {
		const t = e.status === void 0 ? "" : ` (HTTP ${e.status})`, r = e.attempt === void 0 ? "" : ` on attempt ${e.attempt}`, a = e.detail === void 0 ? "" : `: ${e.detail}`;
		super(`Model ${e.phase} failed for ${e.url}${t}${r}${a}`, e.cause === void 0 ? void 0 : { cause: e.cause }), this.name = "ModelTransportError", this.url = e.url, this.phase = e.phase, this.attempt = e.attempt, this.status = e.status, this.retryAfterMs = e.retryAfterMs, this.retryable = e.retryable, this.detail = e.detail;
	}
}, zl = class {
	networkFetch;
	options;
	fetch;
	controller = new AbortController();
	activeBodies = /* @__PURE__ */ new Set();
	now;
	cancellation;
	constructor(e, t) {
		this.networkFetch = e, this.options = t, this.now = t.now ?? Date.now, this.fetch = this.fetchModelAsset.bind(this);
	}
	async cancel(e) {
		if (this.cancellation !== void 0) return await this.cancellation;
		this.controller.signal.aborted || this.controller.abort(e), this.cancellation = Promise.allSettled([...this.activeBodies].map((t) => t.cancel(e))).then(() => {}), await this.cancellation;
	}
	async fetchModelAsset(e, t) {
		const r = Xl(e), a = Kl([
			this.controller.signal,
			this.options.signal,
			e instanceof Request ? e.signal : void 0,
			t?.signal
		]);
		let n;
		try {
			n = await this.networkFetch(e, {
				...t,
				signal: a.signal
			});
		} catch (o) {
			throw a.dispose(), a.signal.aborted ? Kr(a.signal.reason) : new Jt({
				url: r,
				phase: "request",
				attempt: this.options.attempt,
				retryable: !0,
				detail: js(o),
				cause: o
			});
		}
		if (a.signal.aborted) {
			try {
				await n.body?.cancel(a.signal.reason);
			} finally {
				a.dispose();
			}
			throw Kr(a.signal.reason);
		}
		if (!n.ok) {
			a.dispose();
			try {
				await n.body?.cancel();
			} catch {}
			const o = Vl(n.headers.get("retry-after"), this.now());
			throw new Jt({
				url: r,
				phase: "response",
				attempt: this.options.attempt,
				status: n.status,
				...o === void 0 ? {} : { retryAfterMs: o },
				retryable: Hl(n.status),
				detail: n.statusText || "request was not successful"
			});
		}
		return n.body === null ? (a.dispose(), n) : this.wrapBody(n, r, a);
	}
	wrapBody(e, t, r) {
		const a = e.body.getReader();
		let n = !1, o = !1, s;
		const i = () => {
			n || (n = !0, this.activeBodies.delete(u), r.dispose(), a.releaseLock());
		}, u = { cancel: async (l) => {
			if (!(n || o)) {
				o = !0, s = l;
				try {
					await a.cancel(l);
				} finally {
					i();
				}
			}
		} };
		return this.activeBodies.add(u), Yl(e, new ReadableStream({
			pull: async (l) => {
				try {
					const c = await a.read();
					if (o) {
						l.error(Kr(s));
						return;
					}
					if (c.done) {
						i(), l.close();
						return;
					}
					l.enqueue(c.value);
				} catch (c) {
					if (n || i(), r.signal.aborted) {
						l.error(Kr(r.signal.reason));
						return;
					}
					l.error(zs(t, c, this.options.attempt));
				}
			},
			cancel: async (l) => {
				if (!n) {
					o = !0, s = l;
					try {
						await a.cancel(l);
					} finally {
						i();
					}
				}
			}
		}));
	}
};
function zs(e, t, r) {
	return t instanceof Jt ? t : new Jt({
		url: e,
		phase: "body",
		...r === void 0 ? {} : { attempt: r },
		retryable: !0,
		detail: js(t),
		cause: t
	});
}
function jl(e, t, r) {
	return new Jt({
		url: e,
		phase: "body",
		retryable: !0,
		detail: `response ended after ${t} bytes; expected ${r}`
	});
}
function Hl(e) {
	return e === 408 || e === 425 || e === 429 || e >= 500 && e <= 599;
}
function Vl(e, t) {
	if (e === null) return;
	const r = e.trim();
	if (/^\d+$/.test(r)) {
		const n = Number(r);
		return Number.isSafeInteger(n) ? n * 1e3 : void 0;
	}
	const a = Date.parse(r);
	return Number.isFinite(a) ? Math.max(0, a - t) : void 0;
}
function Kl(e) {
	const t = e.filter((n) => n != null);
	if (t.length === 1) return {
		signal: t[0],
		dispose: () => {}
	};
	const r = new AbortController(), a = [];
	for (const n of t) {
		const o = () => {
			r.signal.aborted || r.abort(n.reason);
		};
		if (n.aborted) {
			o();
			break;
		}
		n.addEventListener("abort", o, { once: !0 }), a.push({
			signal: n,
			listener: o
		});
	}
	return {
		signal: r.signal,
		dispose: () => {
			for (const { signal: n, listener: o } of a) n.removeEventListener("abort", o);
		}
	};
}
function Yl(e, t) {
	return new Response(t, {
		status: e.status,
		statusText: e.statusText,
		headers: e.headers
	});
}
function Xl(e) {
	const t = e instanceof Request ? e.url : e.toString();
	return new URL(t, globalThis.location?.href ?? "http://localhost/").href;
}
function Kr(e) {
	return e ?? new DOMException("The operation was aborted", "AbortError");
}
function js(e) {
	return e instanceof Error ? e.message : String(e);
}
const Ql = `parakeet.wgsl:models:v1:`, Hs = "x-parakeet-wgsl-cache-format", Vs = "x-parakeet-wgsl-sha256", Ks = "x-parakeet-wgsl-byte-length", Ys = "1";
function Jl(e, t) {
	const r = new Set(Object.values(t.tensors).map(({ shard: n }) => n)), a = Bt(e);
	return t.files.filter(({ name: n }) => r.has(n) || n === "tokenizer.json").map(({ name: n, byteLength: o, sha256: s }) => ({
		url: new URL(n, a).href,
		byteLength: o,
		sha256: s
	}));
}
var ct = class extends Error {
	code = "MODEL_NOT_CACHED";
	url;
	constructor(e, t) {
		super(t ?? (e === void 0 ? "The selected Parakeet model is not fully cached" : `Parakeet model asset is not cached: ${e}`)), this.name = "ModelNotCachedError", this.url = e;
	}
}, ec = class {
	fetch;
	assets = /* @__PURE__ */ new Map();
	activeNetworkLoads = /* @__PURE__ */ new Set();
	ignoredCacheUrls = /* @__PURE__ */ new Set();
	pendingCacheWrites = /* @__PURE__ */ new Set();
	cachePromise;
	cacheStorage;
	cacheName;
	networkFetch;
	cacheOnly;
	cacheCorruptionDetected = !1;
	bundle;
	bundleParts = /* @__PURE__ */ new Map();
	bundleLayoutComplete = !1;
	bundleLookup;
	bundleFile;
	ignoredBundleUrls = /* @__PURE__ */ new Set();
	verifiedUrls = /* @__PURE__ */ new Set();
	bundleWriter;
	bundleWrites = Promise.resolve();
	bundleWriteFailed = !1;
	bundleFinish;
	constructor(e, t = {}) {
		Ia(e), this.registerAssets([e]), this.cacheOnly = t.cacheOnly === !0;
		const r = t.crossOriginStorage === void 0 ? tc() : t.crossOriginStorage ?? void 0, a = t.crossOriginStorageBundle;
		if (r !== void 0 && a !== void 0) {
			Ia({
				url: e.url,
				...a
			}), this.bundle = {
				identity: {
					byteLength: a.byteLength,
					sha256: a.sha256.toLowerCase()
				},
				storage: r
			};
			const o = Bt(e.url);
			this.bundleParts.set(o, {
				offset: 0,
				asset: this.assets.get(o)
			});
		}
		this.networkFetch = t.fetch ?? globalThis.fetch.bind(globalThis);
		const n = t.cacheStorage ?? (typeof globalThis.caches > "u" ? void 0 : globalThis.caches);
		this.cacheStorage = n, this.cacheName = `${Ql}${e.sha256.toLowerCase()}`, this.cachePromise = n === void 0 ? Promise.resolve(void 0) : this.cacheOnly ? rc(n, this.cacheName) : n.open(this.cacheName).catch(() => {}), this.fetch = this.fetchAsset.bind(this);
	}
	registerAssets(e) {
		for (const t of e) {
			Ia(t);
			const r = Bt(t.url), a = {
				url: r,
				byteLength: t.byteLength,
				sha256: t.sha256.toLowerCase()
			}, n = this.assets.get(r);
			if (n !== void 0 && (n.byteLength !== a.byteLength || n.sha256 !== a.sha256)) throw new Error(`Conflicting integrity records for model asset ${r}`);
			this.assets.set(r, a);
		}
	}
	setCrossOriginStorageBundleLayout(e) {
		if (this.registerAssets(e), this.bundle === void 0 || this.bundleLayoutComplete) return;
		let t = [...this.bundleParts.values()][0].asset.byteLength;
		for (const r of e) {
			const a = Bt(r.url);
			if (this.bundleParts.has(a)) {
				this.fallBackToCacheStorage();
				return;
			}
			const n = this.assets.get(a);
			this.bundleParts.set(a, {
				offset: t,
				asset: n
			}), t += n.byteLength;
		}
		if (t !== this.bundle.identity.byteLength) {
			this.fallBackToCacheStorage();
			return;
		}
		this.bundleLayoutComplete = !0;
	}
	async requireCachedAssets(e) {
		if (this.registerAssets(e), e.length === 0) return;
		await this.lookUpBundle();
		const t = await this.cachePromise;
		if (t === void 0 && this.bundle === void 0) throw new ct();
		for (const r of e) {
			const a = Bt(r.url), n = this.assets.get(a);
			let o = new ct(a);
			if (t !== void 0 && !this.ignoredCacheUrls.has(a)) {
				let s;
				try {
					s = await t.match(a, { ignoreVary: !0 });
				} catch {
					o = new ct(a, `Could not inspect cached Parakeet model asset ${a}`);
				}
				if (s !== void 0 && s.body !== null && Ma(s, n)) continue;
			}
			if (this.readableBundlePart(a) === void 0 || this.bundleFile === void 0) throw o;
		}
	}
	consumeCacheCorruption() {
		const e = this.cacheCorruptionDetected;
		return this.cacheCorruptionDetected = !1, e;
	}
	get maximumCorruptionRetries() {
		const e = this.bundle === void 0 ? 1 : 2;
		return this.assets.size * e;
	}
	async settle() {
		for (; this.pendingCacheWrites.size > 0;) await Promise.all([...this.pendingCacheWrites]);
		this.bundleFinish === void 0 && this.bundle !== void 0 && this.bundleLayoutComplete && [...this.bundleParts.keys()].every((e) => this.verifiedUrls.has(e)) && (this.bundleFinish = this.finishBundle());
	}
	async settleCrossOriginStorage() {
		await this.bundleFinish;
	}
	async cancelInFlight(e) {
		await Promise.allSettled([...this.activeNetworkLoads].map((t) => t.cancel(e))), await this.settle();
	}
	async fetchAsset(e, t) {
		const r = ac(e), a = this.assets.get(r);
		if (a === void 0) throw new Error(`Refusing to fetch unpinned model asset ${r}`);
		if (nc(e, t) !== "GET") throw new Error(`Model assets must be fetched with GET: ${r}`);
		await this.lookUpBundle();
		const n = await this.cachePromise;
		let o = new ct(r);
		if (n !== void 0 && !this.ignoredCacheUrls.has(r)) {
			let l;
			try {
				l = await n.match(r, { ignoreVary: !0 });
			} catch {
				o = new ct(r, `Could not inspect cached Parakeet model asset ${r}`), l = void 0;
			}
			if (l !== void 0) {
				if (Ma(l, a) && l.body !== null) return this.verifiedStoredResponse(r, l, a, {
					label: "Cached model asset",
					evict: async () => {
						this.ignoredCacheUrls.add(r);
						try {
							await n.delete(r, { ignoreVary: !0 });
						} catch {}
					}
				});
				if (!this.cacheOnly) try {
					await n.delete(r, { ignoreVary: !0 });
				} catch {}
			}
		}
		const s = await this.bundleResponse(r);
		if (s !== void 0) return s;
		if (this.cacheOnly) throw o;
		const i = n === void 0 && this.bundle === void 0 ? t : {
			...t,
			cache: "no-store"
		}, u = await this.networkFetch(e, i);
		return u.status !== 200 || u.body === null ? u : this.streamingNetworkResponse(n, r, u, a);
	}
	disableBundle() {
		this.bundle = void 0, this.bundleParts.clear(), this.bundleLayoutComplete = !1;
	}
	readableBundlePart(e) {
		return this.ignoredBundleUrls.has(e) ? void 0 : this.bundleParts.get(e);
	}
	lookUpBundle() {
		return this.bundleLookup ??= (async () => {
			const e = this.bundle;
			if (e !== void 0) try {
				const t = await (await e.storage.getFileHandle(bo(e.identity))).getFile();
				t.size === e.identity.byteLength && (this.bundleFile = t);
			} catch (t) {
				t?.name !== "NotFoundError" && this.fallBackToCacheStorage();
			}
		})(), this.bundleLookup;
	}
	fallBackToCacheStorage() {
		this.disableBundle();
		const e = this.cacheStorage;
		e !== void 0 && !this.cacheOnly && (this.cachePromise = e.open(this.cacheName).catch(() => {}));
	}
	bundleWritable() {
		const e = this.bundle;
		return e === void 0 ? Promise.resolve(void 0) : (this.bundleWriter ??= (async () => {
			try {
				return await (await e.storage.getFileHandle(bo(e.identity), {
					create: !0,
					origins: "*"
				})).createWritable();
			} catch {
				return;
			}
		})(), this.bundleWriter);
	}
	writeToBundle(e, t) {
		this.bundleWrites = this.bundleWrites.then(async () => {
			if (this.bundleWriteFailed) return;
			const r = await this.bundleWritable();
			try {
				if (r === void 0) throw new Error("No bundle writable");
				await r.write({
					type: "write",
					position: e,
					data: t
				});
			} catch {
				this.bundleWriteFailed = !0;
			}
		});
	}
	async abortBundleWriter() {
		this.bundleWriteFailed = !0, await this.bundleWrites;
		const e = await this.bundleWriter;
		try {
			await e?.abort();
		} catch {}
	}
	async finishBundle() {
		try {
			const e = this.bundleFile;
			if (e === void 0 || this.ignoredBundleUrls.size > 0) {
				const t = await this.cachePromise;
				for (const [a, { offset: n, asset: o }] of this.bundleParts) {
					const s = await t?.match(a, { ignoreVary: !0 });
					let i;
					if (s !== void 0 && Ma(s, o) ? i = await s.blob() : e !== void 0 && this.readableBundlePart(a) !== void 0 && (i = e.slice(n, n + o.byteLength)), i?.size !== o.byteLength) throw new Error(`No verified source for bundle part ${a}`);
					this.writeToBundle(n, i);
				}
				await this.bundleWrites;
				const r = await this.bundleWritable();
				if (r === void 0 || this.bundleWriteFailed) throw new Error("The bundle could not be written");
				await r.close();
			}
		} catch {
			await this.abortBundleWriter();
			return;
		}
		try {
			await this.cacheStorage?.delete(this.cacheName);
		} catch {}
	}
	async bundleResponse(e) {
		const t = this.readableBundlePart(e);
		if (t === void 0) return;
		const r = this.bundleFile;
		if (r === void 0) return;
		const { offset: a, asset: n } = t, o = r.slice(a, a + n.byteLength);
		return this.verifiedStoredResponse(e, new Response(o), n, {
			label: "Cross-Origin Storage model asset",
			evict: async () => {
				this.ignoredBundleUrls.add(e);
			}
		});
	}
	verifiedStoredResponse(e, t, r, a) {
		const { label: n } = a, o = t.body.getReader(), s = new Mr();
		let i = 0, u = !1, l = !1;
		const c = () => {
			l || (l = !0, o.releaseLock());
		}, d = async (f) => (this.cacheCorruptionDetected = !0, await a.evict(), this.cacheOnly ? new ct(e, f) : new Error(f)), h = async (f, p) => {
			const _ = await d(p);
			try {
				await o.cancel(_);
			} catch {} finally {
				c();
			}
			f.error(_);
		};
		return Ca(t, new ReadableStream({
			pull: async (f) => {
				let p;
				try {
					p = await o.read();
				} catch {
					if (u) {
						c();
						return;
					}
					await h(f, `${n} ${e} could not be read`);
					return;
				}
				if (u) {
					c();
					return;
				}
				if (p.done) {
					if (i !== r.byteLength) {
						await h(f, `${n} ${e} has ${i} bytes; expected ${r.byteLength}`);
						return;
					}
					const b = s.digestHex();
					if (b !== r.sha256) {
						await h(f, `${n} SHA-256 mismatch for ${e}: ${b}`);
						return;
					}
					c(), this.verifiedUrls.add(e), f.close();
					return;
				}
				const _ = p.value;
				if (i += _.byteLength, i > r.byteLength) {
					await h(f, `${n} ${e} is longer than its pinned byte length`);
					return;
				}
				s.update(_), f.enqueue(_);
			},
			cancel: async (f) => {
				u = !0;
				try {
					await o.cancel(f);
				} finally {
					c();
				}
			}
		}), r, !1);
	}
	streamingNetworkResponse(e, t, r, a) {
		const n = r.body.getReader(), o = new TransformStream(), s = e === void 0 ? void 0 : new TransformStream(), i = o.writable.getWriter(), u = s?.writable.getWriter(), l = new Mr();
		let c = 0, d = u !== void 0, h;
		const f = { cancel: (w) => (h ??= Promise.allSettled([
			n.cancel(w),
			i.abort(w),
			...u === void 0 ? [] : [u.abort(w)]
		]).then(() => {}), d = !1, h) };
		this.activeNetworkLoads.add(f);
		const p = e === void 0 || s === void 0 || u === void 0 ? void 0 : e.put(t, Ca(r, s.readable, a, !0)).catch(async (w) => {
			d = !1;
			try {
				await u.abort(w);
			} catch {}
		}), _ = (async () => {
			try {
				for (;;) {
					let g;
					try {
						g = await n.read();
					} catch (B) {
						throw zs(t, B);
					}
					if (g.done) break;
					const y = g.value;
					if (c += y.byteLength, c > a.byteLength) throw new Error(`Model asset ${t} is longer than its pinned byte length`);
					if (l.update(y), await i.write(y), d && u !== void 0) try {
						await u.write(y);
					} catch {
						d = !1;
					}
				}
				if (c !== a.byteLength) throw jl(t, c, a.byteLength);
				const w = l.digestHex();
				if (w !== a.sha256) throw new Error(`Model asset SHA-256 mismatch for ${t}: ${w}`);
				if (this.verifiedUrls.add(t), await i.close(), d && u !== void 0) try {
					await u.close();
				} catch {
					d = !1;
				}
			} catch (w) {
				throw await f.cancel(w), w;
			} finally {
				this.activeNetworkLoads.delete(f), n.releaseLock(), i.releaseLock(), u?.releaseLock();
			}
		})(), b = Promise.allSettled([_, ...p === void 0 ? [] : [p]]).then(() => {});
		return this.pendingCacheWrites.add(b), b.then(() => this.pendingCacheWrites.delete(b)), Ca(r, o.readable, a, !1);
	}
};
function tc() {
	const e = globalThis.navigator?.crossOriginStorage;
	return typeof e?.getFileHandle == "function" ? { getFileHandle: e.getFileHandle.bind(e) } : void 0;
}
function bo(e) {
	return {
		algorithm: "SHA-256",
		value: e.sha256
	};
}
async function rc(e, t) {
	try {
		return (await e.keys()).includes(t) ? await e.open(t) : void 0;
	} catch {
		return;
	}
}
function Ma(e, t) {
	return e.ok && e.headers.get(Hs) === Ys && e.headers.get(Vs)?.toLowerCase() === t.sha256 && e.headers.get(Ks) === String(t.byteLength);
}
function Ca(e, t, r, a) {
	const n = new Headers(e.headers);
	return n.delete("content-encoding"), n.set("content-length", String(r.byteLength)), a && (n.set(Hs, Ys), n.set(Vs, r.sha256), n.set(Ks, String(r.byteLength))), new Response(t, {
		status: e.status,
		statusText: e.statusText,
		headers: n
	});
}
function ac(e) {
	return Bt(e instanceof Request ? e.url : e.toString());
}
function nc(e, t) {
	return (t?.method ?? (e instanceof Request ? e.method : "GET")).toUpperCase();
}
function Bt(e) {
	return new URL(e, globalThis.location?.href ?? "http://localhost/").href;
}
function Ia(e) {
	if (!Number.isSafeInteger(e.byteLength) || e.byteLength <= 0) throw new TypeError("Model asset byteLength must be a positive integer");
	if (!/^[0-9a-f]{64}$/i.test(e.sha256)) throw new TypeError("Model asset sha256 must be a 64-character hexadecimal digest");
	Bt(e.url);
}
const oc = 4, sc = 4, ic = 500, uc = 8e3, lc = 3e4;
var cc = class extends Error {
	attempts;
	lastError;
	constructor(e, t) {
		const r = t.status === void 0 ? "" : ` (HTTP ${t.status})`, a = t.detail === void 0 ? "" : `: ${t.detail}`;
		super(`Model loading failed after ${e} attempts; last failure was during ${t.phase} for ${t.url}${r}${a}`, { cause: t }), this.name = "ModelLoadRetryExhaustedError", this.attempts = e, this.lastError = t;
	}
};
async function dc(e, t = {}) {
	const r = hc(t), a = t.fetch ?? globalThis.fetch.bind(globalThis);
	let n = 1;
	for (;;) {
		Qa(t.signal);
		const o = new zl(a, {
			attempt: n,
			...t.signal === void 0 ? {} : { signal: t.signal },
			now: r.now
		}), s = {
			number: n,
			fetch: o.fetch,
			cancel: (i) => o.cancel(i)
		};
		try {
			return await e(s);
		} catch (i) {
			if (await o.cancel(i), await t.cleanup?.(i), Qa(t.signal), t.recover?.(i) === !0) continue;
			if (!(i instanceof Jt) || !i.retryable) throw i;
			if (n >= r.maxAttempts) throw new cc(n, i);
			const u = fc(i, n, r);
			t.onRetry?.({
				attempt: n,
				nextAttempt: n + 1,
				maxAttempts: r.maxAttempts,
				delayMs: u,
				error: i
			}), await r.sleep(u, t.signal), n += 1;
		}
	}
}
function hc(e) {
	const t = _c(e.maxAttempts ?? oc, "maxAttempts", 1, sc), r = xa(e.baseDelayMs ?? ic, "baseDelayMs"), a = xa(e.maxDelayMs ?? uc, "maxDelayMs"), n = xa(e.maxRetryAfterMs ?? lc, "maxRetryAfterMs");
	if (a < r) throw new RangeError("maxDelayMs must be greater than or equal to baseDelayMs");
	return {
		maxAttempts: t,
		baseDelayMs: r,
		maxDelayMs: a,
		maxRetryAfterMs: n,
		random: e.random ?? Math.random,
		now: e.now ?? Date.now,
		sleep: e.sleep ?? pc
	};
}
function fc(e, t, r) {
	const a = Math.min(r.maxDelayMs, r.baseDelayMs * 2 ** (t - 1)) * (.5 + Math.min(1, Math.max(0, r.random())) * .5), n = e.retryAfterMs === void 0 ? 0 : Math.min(e.retryAfterMs, r.maxRetryAfterMs);
	return Math.round(Math.max(a, n));
}
async function pc(e, t) {
	Qa(t), e !== 0 && await new Promise((r, a) => {
		const n = setTimeout(s, e), o = () => {
			clearTimeout(n), t?.removeEventListener("abort", o), a(t?.reason ?? new DOMException("The operation was aborted", "AbortError"));
		};
		function s() {
			t?.removeEventListener("abort", o), r();
		}
		t?.addEventListener("abort", o, { once: !0 }), t?.aborted && o();
	});
}
function Qa(e) {
	if (e?.aborted) throw e.reason ?? new DOMException("The operation was aborted", "AbortError");
}
function _c(e, t, r, a) {
	if (!Number.isSafeInteger(e) || e < r || e > a) throw new RangeError(`${t} must be an integer from ${r} through ${a}`);
	return e;
}
function xa(e, t) {
	if (!Number.isFinite(e) || e < 0) throw new RangeError(`${t} must be a non-negative finite number`);
	return e;
}
const Oa = 0;
var mc = class Xs {
	vocabularySize;
	blankTokenId;
	#e;
	constructor(t) {
		this.#e = t, this.vocabularySize = t.length, this.blankTokenId = t.length - 1;
	}
	static fromJSON(t, r = 1024) {
		const a = Cr(t, "tokenizer");
		if (!Array.isArray(a.added_tokens)) throw new TypeError("tokenizer.added_tokens must be an array");
		const n = {
			added_tokens: a.added_tokens,
			decoder: a.decoder,
			model: a.model
		}, o = gc(n.model);
		bc(n.decoder);
		const s = r === 1024 ? "v2" : "Swedish", i = [];
		for (const [l, c] of Object.entries(o.vocab)) wo(i, wr(c, `vocab entry ${JSON.stringify(l)}`), l, "model vocabulary");
		if (Object.keys(o.vocab).length !== r || i.length !== r || i.filter((l) => l !== void 0).length !== r || i[Oa] !== "<unk>") throw new TypeError(`tokenizer.model.vocab must contain the fixed contiguous ${s} vocabulary`);
		const u = n.added_tokens.map(wc);
		if (u.length !== 2 || !yo(u, Oa, "<unk>") || !yo(u, r, "<blank>")) throw new TypeError(`tokenizer.added_tokens must contain only fixed ${s} <unk> and <blank>`);
		return wo(i, r, "<blank>", "added token"), new Xs(Array.from({ length: i.length }, (l, c) => {
			const d = i[c];
			if (d === void 0) throw new TypeError("tokenizer contains an unmapped token ID");
			return d;
		}));
	}
	#t(t) {
		wr(t, "token ID");
		const r = this.#e[t];
		if (r !== void 0) return r;
		throw new RangeError(`Token ID ${t} is not present in tokenizer.json`);
	}
	pieceForTokenId(t) {
		return this.#t(t);
	}
	decode(t) {
		const r = [];
		for (const n of t) wr(n, "token ID"), !(n === Oa || n === this.blankTokenId) && r.push(this.#t(n));
		const a = r.join("").split("▁").join(" ");
		return a.startsWith(" ") ? a.slice(1) : a;
	}
};
function gc(e) {
	const t = Cr(e, "tokenizer.model");
	if (t.type !== "BPE") throw new TypeError("Expected tokenizer.model.type to be \"BPE\"");
	const r = Cr(t.vocab, "tokenizer.model.vocab"), a = {};
	for (const [n, o] of Object.entries(r)) a[n] = wr(o, `vocab entry ${JSON.stringify(n)}`);
	if (t.unk_token !== "<unk>") throw new TypeError("tokenizer.model.unk_token must be \"<unk>\"");
	if (t.byte_fallback !== !1) throw new TypeError("tokenizer.model.byte_fallback must be false");
	return {
		type: "BPE",
		vocab: a
	};
}
function bc(e) {
	const t = Cr(e, "tokenizer.decoder");
	if (t.type !== "Metaspace") throw new TypeError("Expected tokenizer.decoder.type to be \"Metaspace\"");
	if (t.replacement !== "▁") throw new TypeError("tokenizer.decoder.replacement must be \"▁\"");
	if (t.prepend_scheme !== "always") throw new TypeError("tokenizer.decoder.prepend_scheme must be \"always\"");
}
function wc(e) {
	const t = Cr(e, "added token");
	if (typeof t.content != "string") throw new TypeError("added token content must be a string");
	if (typeof t.special != "boolean") throw new TypeError("added token special must be a boolean");
	return {
		id: wr(t.id, "added token ID"),
		content: t.content,
		special: t.special
	};
}
function wo(e, t, r, a) {
	const n = e[t];
	if (n !== void 0 && n !== r) throw new TypeError(`Token ID ${t} maps to both ${JSON.stringify(n)} and ${JSON.stringify(r)} in ${a}`);
	e[t] = r;
}
function yo(e, t, r) {
	return e.some((a) => a.id === t && a.content === r && a.special);
}
function Cr(e, t) {
	if (typeof e != "object" || e === null || Array.isArray(e)) throw new TypeError(`${t} must be an object`);
	return e;
}
function wr(e, t) {
	if (typeof e != "number" || !Number.isSafeInteger(e) || e < 0) throw new TypeError(`${t} must be a non-negative safe integer`);
	return e;
}
const Et = 15 * 16e3, $ = 1280, Fr = $, st = Math.floor((Et - Fr - 160) / $) * $, zt = 2 * 16e3, jt = st - zt, yr = Math.floor((Et - 160) / $) * $;
var yc = class {
	stablePlans = [];
	get plannedWindowCount() {
		return this.stablePlans.length;
	}
	takeStablePrefix(e) {
		Ja(e, "availableSamples");
		const t = [];
		for (;;) {
			const r = this.stablePlans.length, a = r * jt, n = a + st;
			if (e <= n) break;
			const o = r === 0 ? 0 : Fr, s = a - o, i = n - s, u = {
				index: r,
				windowSampleCount: Et,
				logicalStartSample: a,
				logicalEndSample: n,
				sourceStartSample: s,
				sourceEndSample: n,
				readSampleCount: i,
				timestampOffsetSample: a,
				emissionStartSample: a,
				emissionEndSample: n,
				decodeStartFrame: o / $,
				decodeEndFrame: Math.ceil((i - o) / $),
				flushFinal: !1,
				validSampleCount: i
			};
			this.stablePlans.push(u), t.push(u);
		}
		return t;
	}
	finish(e, t) {
		const r = Zs(e, t);
		if (this.stablePlans.length > r.length) throw new Error("Online primary plan extends past the final plan");
		for (let a = 0; a < this.stablePlans.length; a += 1) if (!Sc(this.stablePlans[a], r[a])) throw new Error(`Online primary window ${a} changed when EOF was resolved`);
		return {
			allPlans: r,
			remainingPlans: r.slice(this.stablePlans.length)
		};
	}
};
function Zs(e, t = e) {
	if (Ja(e, "totalSamples"), Ja(t, "speechEndSample"), t > e) throw new RangeError("speechEndSample must not exceed totalSamples");
	if (e === 0) return [];
	const r = [];
	for (let a = 0, n = 0; a < e; a += jt, n += 1) {
		const o = Math.min(t, e) - a, s = a + st >= e;
		let i = 0;
		if (s && o > 0 && a > 0) {
			const B = Math.floor((st - o) / $) * $;
			if (B > 0) {
				const k = Math.floor(a / $) * $;
				i = Math.min(k, B);
			}
		}
		const u = Math.max($, st - i), l = a + u, c = l >= e, d = c ? e : l;
		if (d <= a) break;
		const h = c ? Math.min(d, t) : d;
		if (h <= a) break;
		const f = i > 0 || n === 0 ? 0 : Fr, p = a - Math.max(i, f), _ = c, b = h - p;
		if (b <= 0 || b > Et) throw new Error("Invalid stateless source-window geometry");
		const w = b, g = f;
		if (g % $ !== 0) throw new Error("Stateless decoder start must be frame-aligned");
		const y = {
			index: n,
			windowSampleCount: Et,
			logicalStartSample: a,
			logicalEndSample: d,
			sourceStartSample: p,
			sourceEndSample: h,
			readSampleCount: b,
			timestampOffsetSample: f > 0 ? a : p,
			emissionStartSample: a,
			emissionEndSample: h,
			decodeStartFrame: g / $,
			decodeEndFrame: Math.ceil((b - f) / $),
			flushFinal: _,
			validSampleCount: w
		};
		if (r.push(y), c) break;
	}
	return r;
}
function Sc(e, t) {
	return e.index === t.index && e.windowSampleCount === t.windowSampleCount && e.logicalStartSample === t.logicalStartSample && e.logicalEndSample === t.logicalEndSample && e.sourceStartSample === t.sourceStartSample && e.sourceEndSample === t.sourceEndSample && e.readSampleCount === t.readSampleCount && e.timestampOffsetSample === t.timestampOffsetSample && e.emissionStartSample === t.emissionStartSample && e.emissionEndSample === t.emissionEndSample && e.decodeStartFrame === t.decodeStartFrame && e.decodeEndFrame === t.decodeEndFrame && e.flushFinal === t.flushFinal && e.validSampleCount === t.validSampleCount;
}
function Ja(e, t) {
	if (!Number.isSafeInteger(e) || e < 0) throw new RangeError(`${t} must be a non-negative safe integer`);
}
const Ec = Object.freeze([]);
function vc(e, t) {
	const r = [];
	for (const a of e) {
		const n = t.timestampOffsetSample + a.frameIndex * $, o = n + a.durationFrames * $;
		n < t.emissionStartSample || n >= t.emissionEndSample || r.push({
			tokenId: a.tokenId,
			startSample: n,
			endSample: Math.min(o, t.emissionEndSample),
			durationFrames: a.durationFrames
		});
	}
	return r;
}
var kc = class {
	#e;
	#t;
	#o;
	#r = [];
	#a;
	constructor(e = {}) {
		this.#e = e.tokenPiece ?? (() => {}), this.#t = e.tokenPiece !== void 0, this.#o = e.collectTrace === !0 ? [] : void 0;
	}
	append(e) {
		Ic(e);
		const t = this.#a;
		if (t === void 0) {
			this.#r = [...e.tokens], this.#a = e;
			return;
		}
		if ($c(t, e) > 0) throw new RangeError("incremental stitch windows must be appended in chronological order");
		const r = Rc(this.#r, e.tokens, this.#e, this.#t);
		this.#r = r.tokens, this.#o?.push({
			leftWindowIndex: t.index,
			rightWindowIndex: e.index,
			method: r.method,
			overlapStartSample: e.startSample,
			overlapEndSample: Math.min(t.endSample, e.endSample)
		}), this.#a = e;
	}
	snapshot() {
		let e = Pc(this.#r);
		return e.length > 1 && this.#t && (e = Mc(e, this.#e)), {
			tokens: e,
			trace: this.#o === void 0 ? Ec : [...this.#o]
		};
	}
};
function Pc(e) {
	if (e.length === 0) return [];
	const t = [e[0]];
	let r = e[0].startSample;
	for (let a = 1; a < e.length; a += 1) {
		const n = e[a];
		if (n.startSample >= r) {
			t.push(n), r = n.startSample;
			continue;
		}
		const o = r - n.startSample;
		t.push({
			...n,
			startSample: r,
			endSample: n.endSample + o
		});
	}
	return t;
}
function $c(e, t) {
	return e.startSample - t.startSample || e.index - t.index;
}
function Rc(e, t, r, a) {
	if (e.length === 0) return {
		tokens: [...t],
		method: "disjoint"
	};
	if (t.length === 0) return {
		tokens: [...e],
		method: "disjoint"
	};
	const n = e.at(-1).startSample + $, o = t[0].startSample;
	if (n <= o) return {
		tokens: [...e, ...t],
		method: "disjoint"
	};
	const s = So(e, (h) => h.startSample + $ > o - zt), i = So(t, (h) => h.startSample < n + zt);
	if (s.length < 2 || i.length < 2) return {
		tokens: vo(e, t, n, o, r, a),
		method: "midpoint"
	};
	const u = (h, f) => en(h.token.tokenId, f.token.tokenId, r) && Math.abs(h.token.startSample - f.token.startSample) < zt / 2, l = Bc(s, i, u), c = Math.max(Math.floor(s.length / 2), 1);
	if (l.length >= c) return {
		tokens: Eo(l, s, i, e, t, r, a),
		method: "contiguous"
	};
	const d = Ac(s, i, u);
	return d.length === 0 ? {
		tokens: vo(e, t, n, o, r, a),
		method: "midpoint"
	} : {
		tokens: Eo(d, s, i, e, t, r, a),
		method: "lcs"
	};
}
function So(e, t) {
	const r = [];
	for (let a = 0; a < e.length; a += 1) {
		const n = e[a];
		t(n) && r.push({
			index: a,
			token: n
		});
	}
	return r;
}
function Bc(e, t, r) {
	let a = [];
	for (let n = 0; n < e.length; n += 1) for (let o = 0; o < t.length; o += 1) {
		if (!r(e[n], t[o])) continue;
		const s = [];
		let i = n, u = o;
		for (; i < e.length && u < t.length && r(e[i], t[u]);) s.push({
			leftOffset: i,
			rightOffset: u
		}), i += 1, u += 1;
		s.length > a.length && (a = s);
	}
	return a;
}
function Ac(e, t, r) {
	const a = t.length + 1, n = new Uint32Array((e.length + 1) * a);
	for (let u = 1; u <= e.length; u += 1) for (let l = 1; l <= t.length; l += 1) {
		const c = u * a + l;
		n[c] = r(e[u - 1], t[l - 1]) ? n[(u - 1) * a + l - 1] + 1 : Math.max(n[(u - 1) * a + l], n[u * a + l - 1]);
	}
	const o = [];
	let s = e.length, i = t.length;
	for (; s > 0 && i > 0;) r(e[s - 1], t[i - 1]) ? (o.push({
		leftOffset: s - 1,
		rightOffset: i - 1
	}), s -= 1, i -= 1) : n[(s - 1) * a + i] > n[s * a + i - 1] ? s -= 1 : i -= 1;
	return o.reverse(), o;
}
function Eo(e, t, r, a, n, o, s) {
	const i = e.map(({ leftOffset: b }) => t[b].index), u = e.map(({ rightOffset: b }) => r[b].index), l = [], c = i[0];
	c > 0 && l.push(...a.slice(0, c));
	for (let b = 0; b < e.length; b += 1) {
		const w = i[b], g = u[b];
		if (l.push(a[w]), b === e.length - 1) continue;
		const y = i[b + 1], B = u[b + 1], k = a.slice(w + 1, y), O = n.slice(g + 1, B);
		l.push(...O.length > k.length ? O : k);
	}
	const d = u.at(-1);
	if (d + 1 >= n.length) return l;
	const h = n.slice(d + 1);
	if (!s) return l.push(...h), l;
	if (it(h[0].tokenId, o)) return l.push(...h), l;
	const f = Tc(n, d, o);
	if (f !== void 0 && Lc(l, o)) return l.push(...n.slice(f)), l;
	let p = i.at(-1) + 1;
	for (; p < a.length && !it(a[p].tokenId, o);) l.push(a[p]), p += 1;
	const _ = h.findIndex((b) => it(b.tokenId, o));
	return _ >= 0 ? l.push(...h.slice(_)) : l.push(...h), l;
}
function Tc(e, t, r) {
	for (let a = t; a >= 0; a -= 1) if (it(e[a].tokenId, r)) return a;
}
function Lc(e, t) {
	for (let r = e.length - 1; r >= 0; r -= 1) if (it(e[r].tokenId, t)) return e.splice(r), !0;
	return !1;
}
function vo(e, t, r, a, n, o) {
	const s = (r + a) / 2;
	let i = e.findIndex((l) => l.startSample >= s);
	i < 0 && (i = e.length);
	let u = t.findIndex((l) => l.startSample >= s);
	if (u < 0 && (u = t.length), o && i > 0) for (; i < e.length && !it(e[i].tokenId, n);) i += 1;
	if (o) {
		let l = u;
		for (; l < t.length && !it(t[l].tokenId, n);) l += 1;
		l < t.length && (u = l);
	}
	return [...e.slice(0, i), ...t.slice(u)];
}
function it(e, t) {
	const r = t(e);
	return r === void 0 || r.length === 0 ? !1 : En(r) || /^[\p{P}\p{S}]+$/u.test(r);
}
function Qs(e, t) {
	const r = t(e);
	return r !== void 0 && r.length > 0 && /^[\p{P}\p{S}]+$/u.test(r);
}
function en(e, t, r) {
	if (e === t) return !0;
	const a = r(e), n = r(t);
	return a !== void 0 && n !== void 0 && a.toLowerCase() === n.toLowerCase();
}
function Mc(e, t) {
	if (e.length < 2) return [...e];
	const r = [];
	for (const s of e) {
		const i = t(s.tokenId) ?? "";
		r.length === 0 || En(i) ? r.push({
			tokens: [s],
			core: "",
			startSample: s.startSample,
			endsSentence: !1
		}) : r.at(-1).tokens.push(s);
	}
	for (const s of r) {
		const i = s.tokens.map((u) => Cc(t(u.tokenId) ?? "")).join("");
		s.core = i.replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, ""), s.endsSentence = /[.?!:]$/u.test(i);
	}
	const a = new Array(r.length).fill(!0);
	let n = -1;
	for (let s = 0; s < r.length; s += 1) {
		if (n < 0) {
			n = s;
			continue;
		}
		const i = r[n], u = r[s];
		if (!(i.core.length > 0 && u.core.length > 0 && i.core !== u.core && i.core.toLowerCase() === u.core.toLowerCase() && /^\p{L}/u.test(u.core) && !i.endsSentence && u.startSample - i.startSample <= zt)) {
			n = s;
			continue;
		}
		u.core === u.core.toLowerCase() && i.core !== i.core.toLowerCase() ? (a[n] = !1, n = s) : a[s] = !1;
	}
	const o = [];
	for (let s = 0; s < r.length; s += 1) a[s] && o.push(...r[s].tokens);
	return o;
}
function En(e) {
	return e.startsWith("▁") || e.startsWith(" ");
}
function Cc(e) {
	return En(e) ? e.slice(1) : e;
}
function Ic(e) {
	if ($t(e.index, "window index"), $t(e.startSample, "window startSample"), $t(e.endSample, "window endSample"), e.endSample < e.startSample) throw new RangeError("window endSample must not precede startSample");
	let t = Number.NEGATIVE_INFINITY;
	for (const r of e.tokens) {
		if ($t(r.tokenId, "tokenId"), $t(r.startSample, "token startSample"), $t(r.endSample, "token endSample"), $t(r.durationFrames, "token durationFrames"), r.endSample < r.startSample) throw new RangeError("token endSample must not precede startSample");
		if (r.startSample < t) throw new RangeError("tokens must be sorted by startSample");
		t = r.startSample;
	}
}
function $t(e, t) {
	if (!Number.isSafeInteger(e) || e < 0) throw new RangeError(`${t} must be a non-negative safe integer`);
}
const Js = 256;
var ko = class {
	buffers;
	bufferByteLengths;
	byteLength;
	destroyed = !1;
	constructor(e, t, r = "parakeet-activation-arena") {
		const a = typeof t == "number" ? [{
			label: r,
			byteLength: t
		}] : [...t];
		if (a.length === 0) throw new RangeError("Activation arena must contain at least one buffer");
		for (const o of a) xc(e, o.byteLength);
		const n = [];
		try {
			for (const o of a) n.push(e.createBuffer({
				label: o.label,
				size: o.byteLength,
				usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
			}));
		} catch (o) {
			for (const s of n) s.destroy();
			throw o;
		}
		this.buffers = Object.freeze(n), this.bufferByteLengths = Object.freeze(a.map((o) => o.byteLength)), this.byteLength = this.bufferByteLengths.reduce((o, s) => o + s, 0);
	}
	get bufferCount() {
		return this.buffers.length;
	}
	get largestBufferByteLength() {
		return Math.max(...this.bufferByteLengths);
	}
	slice(e, t, r, a = 0) {
		this.assertAlive();
		const n = this.bufferByteLengths[a];
		if (n === void 0 || !Number.isSafeInteger(t) || !Number.isSafeInteger(r) || t < 0 || r <= 0 || t % Js !== 0 || r % 4 !== 0 || t + r > n) throw new RangeError(`Invalid activation slice ${e}`);
		return a === 0 ? {
			label: e,
			byteOffset: t,
			byteLength: r
		} : {
			label: e,
			bufferIndex: a,
			byteOffset: t,
			byteLength: r
		};
	}
	binding(e) {
		return {
			buffer: this.bufferFor(e),
			offset: e.byteOffset,
			size: e.byteLength
		};
	}
	bufferFor(e) {
		this.assertAlive();
		const t = e.bufferIndex ?? 0, r = this.buffers[t], a = this.bufferByteLengths[t];
		if (r === void 0 || a === void 0 || e.byteOffset < 0 || e.byteLength <= 0 || e.byteOffset + e.byteLength > a) throw new RangeError(`Invalid activation slice ${e.label}`);
		return r;
	}
	bufferByteLengthFor(e) {
		return this.bufferFor(e), this.bufferByteLengths[e.bufferIndex ?? 0];
	}
	upload(e, t, r) {
		const a = this.bufferFor(t);
		if (r.byteLength > t.byteLength || r.byteLength % 4 !== 0) throw new RangeError(`Upload does not fit ${t.label}`);
		e.queue.writeBuffer(a, t.byteOffset, r);
	}
	destroy() {
		if (!this.destroyed) {
			this.destroyed = !0;
			for (const e of this.buffers) e.destroy();
		}
	}
	assertAlive() {
		if (this.destroyed) throw new Error("Activation arena was destroyed");
	}
};
function xc(e, t) {
	if (!Number.isSafeInteger(t) || t <= 0 || t % Js !== 0) throw new RangeError("Activation arena buffers must be positive 256-byte multiples");
	if (t > e.limits.maxBufferSize || t > e.limits.maxStorageBufferBindingSize) throw new Error("Activation arena exceeds the WebGPU device limits");
}
function gt(e, t) {
	return Math.ceil(e / t) * t;
}
const ei = ["shader-f16", "subgroups"], Oc = ["subgroups"], Fc = ["shader-f16"], Nc = [];
const vn = ["timestamp-query"], Uc = [...ei, ...vn], J = Object.freeze({
	precision: "fp16",
	kernelBackend: "subgroups",
	requiredFeatures: ei
}), ti = Object.freeze({
	precision: "fp32",
	kernelBackend: "subgroups",
	requiredFeatures: Oc
}), Wc = Object.freeze({
	precision: "fp16",
	kernelBackend: "portable",
	requiredFeatures: Fc
}), Gc = Object.freeze({
	precision: "fp32",
	kernelBackend: "portable",
	requiredFeatures: Nc
}), ri = [
	"maxBufferSize",
	"maxStorageBufferBindingSize",
	"maxUniformBufferBindingSize",
	"maxBindGroups",
	"maxBindingsPerBindGroup",
	"maxStorageBuffersPerShaderStage",
	"maxUniformBuffersPerShaderStage",
	"maxDynamicStorageBuffersPerPipelineLayout",
	"maxDynamicUniformBuffersPerPipelineLayout",
	"maxComputeWorkgroupStorageSize",
	"maxComputeInvocationsPerWorkgroup",
	"maxComputeWorkgroupSizeX",
	"maxComputeWorkgroupSizeY",
	"maxComputeWorkgroupSizeZ",
	"maxComputeWorkgroupsPerDimension",
	"minStorageBufferOffsetAlignment",
	"minUniformBufferOffsetAlignment"
], Po = /* @__PURE__ */ new Set(["minStorageBufferOffsetAlignment", "minUniformBufferOffsetAlignment"]);
var dr = class extends Error {
	code;
	deficits;
	constructor(e, t, r = []) {
		super(t), this.name = "WebGpuUnavailableError", this.code = e, this.deficits = r;
	}
};
function qc(e, t = vn) {
	const r = new Set(e), a = [];
	for (const n of t) !r.has(n) || a.includes(n) || a.push(n);
	return a;
}
function Dc(e, t, r) {
	const a = new Set(e), n = a.has("subgroups") && t === 32 && r === 32;
	return a.has("shader-f16") ? n ? J : Wc : n ? ti : Gc;
}
function $o(e) {
	const t = e, r = {};
	for (const a of ri) {
		const n = t[a];
		if (typeof n != "number" || !Number.isFinite(n)) throw new TypeError(`WebGPU limit ${a} is unavailable or non-numeric`);
		r[a] = n;
	}
	return Object.freeze(r);
}
function zc(e, t) {
	const r = e, a = [];
	for (const [n, o] of Object.entries(t)) {
		if (o === void 0) continue;
		const s = n;
		if (!ri.includes(s)) throw new TypeError(`Unknown Parakeet WebGPU limit ${n}`);
		if (!Number.isFinite(o) || o < 0 || !Number.isInteger(o)) throw new RangeError(`Requested WebGPU limit ${s} must be a non-negative integer`);
		const i = r[s];
		if (typeof i != "number" || !Number.isFinite(i)) {
			a.push({
				name: s,
				requested: o,
				available: NaN,
				relation: Po.has(s) ? "at-most" : "at-least"
			});
			continue;
		}
		Po.has(s) ? i > o && a.push({
			name: s,
			requested: o,
			available: i,
			relation: "at-most"
		}) : i < o && a.push({
			name: s,
			requested: o,
			available: i,
			relation: "at-least"
		});
	}
	return a;
}
async function jc(e = {}) {
	if (globalThis.isSecureContext === !1) throw new dr("INSECURE_CONTEXT", "WebGPU requires HTTPS or a localhost secure context");
	const t = e.gpu ?? globalThis.navigator?.gpu;
	if (!t) throw new dr("WEBGPU_UNAVAILABLE", "This runtime does not expose navigator.gpu");
	const r = await t.requestAdapter({
		powerPreference: "high-performance",
		forceFallbackAdapter: !1
	});
	if (!r) throw new dr("ADAPTER_UNAVAILABLE", "No WebGPU adapter is available");
	const a = e.requiredLimits ?? {}, n = zc(r.limits, a);
	if (n.length > 0) throw new dr("LIMIT_UNAVAILABLE", `The WebGPU adapter cannot satisfy model limits: ${n.map(({ name: _, requested: b, available: w, relation: g }) => `${_} must be ${g} ${b}; adapter reports ${w}`).join("; ")}`, n);
	const o = Ro(r.features), s = Hc(r), i = Dc(o, s.subgroupMinSize, s.subgroupMaxSize), u = i.requiredFeatures.filter((p) => !o.includes(p));
	if (u.length > 0) throw new dr("FEATURE_UNAVAILABLE", `This browser does not expose the required WebGPU feature${u.length === 1 ? "" : "s"}: ` + u.join(", "));
	const l = qc(o, e.optionalFeatures ?? vn), c = [...i.requiredFeatures, ...l], d = await r.requestDevice({
		requiredFeatures: c,
		requiredLimits: { ...a },
		defaultQueue: { label: "parakeet-wgsl-default-queue" },
		label: "parakeet-wgsl-device"
	}), h = Ro(d.features), f = {};
	for (const p of Uc) f[p] = Object.freeze({
		adapterSupported: o.includes(p),
		deviceEnabled: h.includes(p),
		required: i.requiredFeatures.includes(p),
		requested: c.includes(p)
	});
	return {
		adapter: r,
		device: d,
		executionProfile: i,
		report: Object.freeze({
			executionProfile: i,
			adapterInfo: s,
			adapterFeatures: o,
			deviceFeatures: h,
			stockFeatures: Object.freeze(f),
			requiredFeatures: Object.freeze([...i.requiredFeatures]),
			requestedOptionalFeatures: Object.freeze([...l]),
			adapterLimits: $o(r.limits),
			deviceLimits: $o(d.limits),
			requestedLimits: Object.freeze({ ...a })
		})
	};
}
function Ro(e) {
	return Array.from(e, String).sort();
}
function Hc(e) {
	const t = e.info, r = Bo(t.subgroupMinSize), a = Bo(t.subgroupMaxSize), n = typeof t.isFallbackAdapter == "boolean" ? t.isFallbackAdapter : void 0;
	return Object.freeze({
		vendor: Yr(t.vendor),
		architecture: Yr(t.architecture),
		device: Yr(t.device),
		description: Yr(t.description),
		...r === void 0 ? {} : { subgroupMinSize: r },
		...a === void 0 ? {} : { subgroupMaxSize: a },
		...n === void 0 ? {} : { isFallbackAdapter: n }
	});
}
function Yr(e) {
	return typeof e == "string" ? e : "";
}
function Bo(e) {
	return typeof e == "number" && Number.isFinite(e) ? e : void 0;
}
function ai(e, t, r) {
	for (const [o, s] of [
		["parameterBytes", e],
		["slotCapacity", t],
		["minUniformBufferOffsetAlignment", r]
	]) if (!Number.isSafeInteger(s) || s <= 0) throw new RangeError(`${o} must be a positive integer`);
	if (e % 4 !== 0) throw new RangeError("Uniform parameter bytes must be word aligned");
	const a = Math.ceil(e / r) * r, n = a * t;
	if (!Number.isSafeInteger(n)) throw new RangeError("Uniform parameter pool is too large");
	return {
		parameterBytes: e,
		slotCapacity: t,
		slotStride: a,
		byteLength: n
	};
}
var tr = class {
	device;
	parameterBytes;
	slotCapacity;
	byteLength;
	slotStride;
	buffer;
	bindings = /* @__PURE__ */ new Map();
	destroyed = !1;
	constructor(e, t, r, a) {
		this.device = e, this.parameterBytes = t, this.slotCapacity = r;
		const n = ai(t, r, e.limits.minUniformBufferOffsetAlignment);
		this.byteLength = n.byteLength, this.slotStride = n.slotStride, this.buffer = e.createBuffer({
			label: a,
			size: n.byteLength,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
		});
	}
	get usedSlots() {
		return this.bindings.size;
	}
	bindingFor(e, t) {
		if (this.destroyed) throw new Error("Uniform parameter pool was destroyed");
		const r = Vc(t);
		if (r.byteLength !== this.parameterBytes) throw new RangeError(`${e} parameters must be exactly ${this.parameterBytes} bytes`);
		const a = Kc(r), n = this.bindings.get(a);
		if (n !== void 0) return n;
		if (this.bindings.size >= this.slotCapacity) throw new Error(`${e} exceeds uniform parameter pool capacity ${this.slotCapacity}`);
		const o = this.bindings.size * this.slotStride;
		this.device.queue.writeBuffer(this.buffer, o, t);
		const s = {
			buffer: this.buffer,
			offset: o,
			size: this.parameterBytes
		};
		return this.bindings.set(a, s), s;
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.bindings.clear(), this.buffer.destroy());
	}
};
function Vc(e) {
	return ArrayBuffer.isView(e) ? new Uint8Array(e.buffer, e.byteOffset, e.byteLength) : new Uint8Array(e);
}
function Kc(e) {
	let t = `${e.byteLength}:`;
	for (const r of e) t += r.toString(16).padStart(2, "0");
	return t;
}
const ke = 192, dt = 32, Ht = ke / dt, ni = 128, kn = 8, Mt = 1024, te = ni / 4, Fa = Mt * 3 / 4, Xr = Mt / 4, ge = 6, Vt = 16, Na = 8;
const Yc = 14888, Xc = 14888;
var Zc = class {
	label;
	output;
	pipeline;
	bindGroup;
	workgroups;
	destroyed = !1;
	constructor(e, t, r, a, n) {
		this.label = e, this.output = t, this.pipeline = r, this.bindGroup = a, this.workgroups = n;
	}
	encode(e, t, r) {
		if (this.destroyed) throw new Error(`${this.label} was destroyed`);
		const a = r?.batchSize ?? this.workgroups[2];
		if (!Number.isSafeInteger(a) || a <= 0 || a > this.workgroups[2]) throw new RangeError(`${this.label} active batch must be in [1, ${this.workgroups[2]}]`);
		const n = e.beginComputePass(t === void 0 ? { label: this.label } : {
			label: this.label,
			timestampWrites: t
		});
		n.setPipeline(this.pipeline), n.setBindGroup(0, this.bindGroup), n.dispatchWorkgroups(this.workgroups[0], this.workgroups[1], a), n.end();
	}
	destroy() {
		this.destroyed || (this.destroyed = !0);
	}
}, Ao = class oi {
	device;
	arena;
	pipeline;
	layout;
	parameterPool;
	executionProfile;
	destroyed = !1;
	constructor(t, r, a, n, o, s) {
		this.device = t, this.arena = r, this.pipeline = a, this.layout = n, this.parameterPool = o, this.executionProfile = s;
	}
	get uniformParameterPoolBytes() {
		return this.parameterPool.byteLength;
	}
	get uniformParameterPoolUsedSlots() {
		return this.parameterPool.usedSlots;
	}
	static async create(t, r, a, n = J) {
		if (n.kernelBackend === "subgroups" && !t.features.has("subgroups")) throw new Error("Parakeet relative attention requires WebGPU subgroups");
		if (n.precision === "fp16" && !t.features.has("shader-f16")) throw new Error("Parakeet FP16 relative attention requires WebGPU shader-f16");
		if (t.limits.maxComputeInvocationsPerWorkgroup < ke || t.limits.maxComputeWorkgroupSizeX < ke) throw new Error(`Parakeet relative attention requires a ${ke}-lane workgroup`);
		const o = td(n);
		if (t.limits.maxComputeWorkgroupStorageSize < o) throw new Error(`Parakeet relative attention requires ${o} bytes of workgroup storage`);
		const s = n.kernelBackend === "portable" ? n.precision === "fp16" ? "parakeet-relative-attention-portable" : "parakeet-relative-attention-fp32-portable" : n.precision === "fp16" ? "parakeet-relative-attention" : "parakeet-relative-attention-fp32", i = t.createBindGroupLayout({
			label: "parakeet-relative-attention-bindings",
			entries: [
				xt(0, !1),
				xt(1, !0),
				xt(2, !0),
				xt(3, !0),
				xt(4, !1),
				xt(5, !1),
				{
					binding: 6,
					visibility: GPUShaderStage.COMPUTE,
					buffer: { type: "uniform" }
				}
			]
		}), u = t.createShaderModule({
			label: s,
			code: ed(n)
		}), l = (await u.getCompilationInfo()).messages.filter((h) => h.type === "error");
		if (l.length > 0) throw new Error(`Relative attention WGSL failed: ${l.map((h) => h.message).join("; ")}`);
		const c = await t.createComputePipelineAsync({
			label: s,
			layout: t.createPipelineLayout({ bindGroupLayouts: [i] }),
			compute: {
				module: u,
				entryPoint: "main"
			}
		}), d = new tr(t, 32, a, "parakeet-relative-attention-parameter-pool");
		return new oi(t, r, c, i, d, n);
	}
	createDispatch(t) {
		if (t.batchSize <= 0 || t.frames <= 0 || t.frames > ke) throw new RangeError(`Unsupported attention shape for ${t.label}`);
		const r = t.frames * 2 - 1, a = si(this.executionProfile), n = Zr([t.batchSize, t.frames], `${t.label} attention rows`);
		Ua(t.qkv, Zr([
			n,
			Mt * 3,
			a
		], `${t.label} attention QKV`), "QKV", t.label), Ua(t.output, Zr([
			n,
			Mt,
			a
		], `${t.label} attention output`), "output", t.label), Ua(t.validLengths, Zr([t.batchSize, Uint32Array.BYTES_PER_ELEMENT], `${t.label} attention valid lengths`), "valid lengths", t.label), Qc(t.projectedPositions, r, this.executionProfile), To(t.biasU, `${t.label} bias U`), To(t.biasV, `${t.label} bias V`);
		const o = /* @__PURE__ */ new ArrayBuffer(32);
		new Uint32Array(o, 0, 3).set([
			t.batchSize,
			t.frames,
			t.frames * 2 - 1
		]);
		const s = this.parameterPool.bindingFor(t.label, o), i = this.device.createBindGroup({
			label: `${t.label}-bindings`,
			layout: this.layout,
			entries: [
				{
					binding: 0,
					resource: this.arena.binding(t.qkv)
				},
				{
					binding: 1,
					resource: t.projectedPositions.binding
				},
				{
					binding: 2,
					resource: t.biasU.binding
				},
				{
					binding: 3,
					resource: t.biasV.binding
				},
				{
					binding: 4,
					resource: this.arena.binding(t.validLengths)
				},
				{
					binding: 5,
					resource: this.arena.binding(t.output)
				},
				{
					binding: 6,
					resource: s
				}
			]
		});
		return new Zc(t.label, t.output, this.pipeline, i, [
			Math.ceil(t.frames / ge),
			kn,
			t.batchSize
		]);
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.parameterPool.destroy());
	}
};
function Qc(e, t, r) {
	const a = [t, Mt], n = [
		kn,
		te,
		t,
		4
	], o = r.precision === "fp16" ? "float16" : "float32", s = si(r), i = e.runtimeRecord;
	if (i.dtype !== o || i.layout !== "head-vector-position-vec4" || i.byteLength !== t * Mt * s || !ia(i.logicalShape, a) || !ia(i.storageShape, n)) throw new Error(`Projected positions must be ${o} head-vector-position-vec4, logical [${a.join(",")}], storage [${n.join(",")}]`);
}
function To(e, t) {
	const r = [kn, ni], a = e.runtimeRecord;
	if (a.dtype !== "float32" || a.layout !== "head-by-channel" || a.byteLength !== Mt * Float32Array.BYTES_PER_ELEMENT || !ia(a.logicalShape, r) || !ia(a.storageShape, r)) throw new Error(`${t} must be float32 head-by-channel logical/storage [${r.join(",")}]`);
}
function si(e) {
	return e.precision === "fp16" ? 2 : 4;
}
function Ua(e, t, r, a) {
	if (e.byteLength < t) throw new RangeError(`${a} ${r} needs ${t} bytes; arena slice has ${e.byteLength}`);
}
function Zr(e, t) {
	const r = e.reduce((a, n) => a * n, 1);
	if (!Number.isSafeInteger(r) || r <= 0) throw new RangeError(`${t} byte length exceeds the safe integer range`);
	return r;
}
function ia(e, t) {
	return e.length === t.length && e.every((r, a) => r === t[a]);
}
function xt(e, t) {
	return {
		binding: e,
		visibility: GPUShaderStage.COMPUTE,
		buffer: { type: t ? "read-only-storage" : "storage" }
	};
}
const tn = `
enable f16;
enable subgroups;

struct Params {
  batch_size: u32,
  frames: u32,
  position_rows: u32,
  _pad0: u32,
  _pad1: vec4<u32>,
};

@group(0) @binding(0) var<storage, read_write> qkv: array<vec4<f16>>;
@group(0) @binding(1) var<storage, read> positions: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> bias_u: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> bias_v: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> valid_lengths: array<u32>;
@group(0) @binding(5) var<storage, read_write> context: array<vec4<f16>>;
@group(0) @binding(6) var<uniform> params: Params;

var<workgroup> query_u: array<
  vec4<f32>,
  ${ge * te}
>;
var<workgroup> query_v: array<
  vec4<f32>,
  ${ge * te}
>;
var<workgroup> scores: array<
  f32,
  ${ge * ke}
>;
var<workgroup> value_tile: array<
  vec4<f16>,
  ${Vt * te}
>;
var<workgroup> subgroup_partials: array<f32, ${Ht}>;
var<workgroup> valid_shared: u32;
var<workgroup> reduction_shared: f32;

fn accumulate_score_vector(
  query_with_u: vec4<f32>,
  query_with_v: vec4<f32>,
  key: vec4<f32>,
  relative_key: vec4<f32>,
  initial: f32,
) -> f32 {
  var result = initial;
  result = fma(query_with_u.x, key.x, result);
  result = fma(query_with_v.x, relative_key.x, result);
  result = fma(query_with_u.y, key.y, result);
  result = fma(query_with_v.y, relative_key.y, result);
  result = fma(query_with_u.z, key.z, result);
  result = fma(query_with_v.z, relative_key.z, result);
  result = fma(query_with_u.w, key.w, result);
  result = fma(query_with_v.w, relative_key.w, result);
  return result;
}

@compute @workgroup_size(${ke}, 1, 1)
fn main(
  @builtin(local_invocation_index) lane: u32,
  @builtin(subgroup_invocation_id) subgroup_lane: u32,
  @builtin(subgroup_id) subgroup_slot: u32,
  @builtin(subgroup_size) subgroup_size: u32,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let query_base = group.x * ${ge}u;
  let head = group.y;
  let batch = group.z;
  let head_vector_offset = head * ${te}u;

  if (lane == 0u) {
    valid_shared = min(valid_lengths[batch], params.frames);
  }
  workgroupBarrier();
  if (subgroup_size != ${dt}u) {
    return;
  }
  let valid = workgroupUniformLoad(&valid_shared);

  if (query_base >= valid) {
    if (lane < ${ge * te}u) {
      let query_slot = lane / ${te}u;
      let vector = lane - query_slot * ${te}u;
      let query = query_base + query_slot;
      if (query < params.frames) {
        let row = batch * params.frames + query;
        context[
          row * ${Xr}u
          + head_vector_offset
          + vector
        ] = vec4<f16>(0.0h);
      }
    }
    return;
  }

  if (lane < ${ge * te}u) {
    let query_slot = lane / ${te}u;
    let vector = lane - query_slot * ${te}u;
    let query = query_base + query_slot;
    let query_shared_index = query_slot * ${te}u + vector;
    if (query < params.frames) {
      let row = batch * params.frames + query;
      let query_vector = vec4<f32>(
        qkv[
          row * ${Fa}u
          + head_vector_offset
          + vector
        ]
      );
      query_u[query_shared_index] =
        query_vector + bias_u[head_vector_offset + vector];
      query_v[query_shared_index] =
        query_vector + bias_v[head_vector_offset + vector];
    } else {
      query_u[query_shared_index] = vec4<f32>(0.0);
      query_v[query_shared_index] = vec4<f32>(0.0);
    }
  }
  workgroupBarrier();

  var query_scores: array<f32, ${ge}>;
  for (
    var query_slot = 0u;
    query_slot < ${ge}u;
    query_slot += 1u
  ) {
    query_scores[query_slot] = select(
      -3.402823466e+38,
      0.0,
      lane < valid
    );
  }

  if (lane < valid) {
    let key_row = batch * params.frames + lane;
    for (var vector = 0u; vector < ${te}u; vector += 1u) {
      let key = vec4<f32>(
        qkv[
          key_row * ${Fa}u
          + ${Xr}u
          + head_vector_offset
          + vector
        ]
      );
      for (
        var query_slot = 0u;
        query_slot < ${ge}u;
        query_slot += 1u
      ) {
        let query = query_base + query_slot;
        if (query < valid) {
          let relative_position = params.frames - 1u - query + lane;
          let relative_key = vec4<f32>(
            positions[
              (head_vector_offset + vector) * params.position_rows
              + relative_position
            ]
          );
          let query_shared_index =
            query_slot * ${te}u + vector;
          query_scores[query_slot] = accumulate_score_vector(
            query_u[query_shared_index],
            query_v[query_shared_index],
            key,
            relative_key,
            query_scores[query_slot]
          );
        }
      }
    }
    for (
      var query_slot = 0u;
      query_slot < ${ge}u;
      query_slot += 1u
    ) {
      if (query_base + query_slot < valid) {
        query_scores[query_slot] *= ${1 / Math.sqrt(128)};
      }
    }
  }

  for (
    var query_slot = 0u;
    query_slot < ${ge}u;
    query_slot += 1u
  ) {
    let score_index = query_slot * ${ke}u + lane;
    scores[score_index] = query_scores[query_slot];

    let subgroup_maximum = subgroupMax(query_scores[query_slot]);
    if (subgroup_lane == 0u) {
      subgroup_partials[subgroup_slot] = subgroup_maximum;
    }
    workgroupBarrier();
    if (lane == 0u) {
      var maximum = -3.402823466e+38;
      for (
        var subgroup = 0u;
        subgroup < ${Ht}u;
        subgroup += 1u
      ) {
        maximum = max(maximum, subgroup_partials[subgroup]);
      }
      reduction_shared = maximum;
    }
    workgroupBarrier();
    let maximum = workgroupUniformLoad(&reduction_shared);
    var exponential = 0.0;
    if (lane < valid) {
      exponential = exp(query_scores[query_slot] - maximum);
    }

    let subgroup_sum = subgroupAdd(exponential);
    if (subgroup_lane == 0u) {
      subgroup_partials[subgroup_slot] = subgroup_sum;
    }
    workgroupBarrier();
    if (lane == 0u) {
      var sum = 0.0;
      for (
        var subgroup = 0u;
        subgroup < ${Ht}u;
        subgroup += 1u
      ) {
        sum += subgroup_partials[subgroup];
      }
      reduction_shared = 1.0 / sum;
    }
    workgroupBarrier();
    let inverse_sum = workgroupUniformLoad(&reduction_shared);
    scores[score_index] = exponential * inverse_sum;
  }
  workgroupBarrier();

  let output_lane =
    lane < ${ge * te}u;
  let output_query_slot = lane / ${te}u;
  let output_vector =
    lane - output_query_slot * ${te}u;
  let output_query = query_base + output_query_slot;
  var output_value = vec4<f32>(0.0);

  for (
    var tile_start = 0u;
    tile_start < valid;
    tile_start += ${Vt}u
  ) {
    let tile_keys = min(${Vt}u, valid - tile_start);
    let tile_vectors = tile_keys * ${te}u;
    for (
      var tile_vector = lane;
      tile_vector < tile_vectors;
      tile_vector += ${ke}u
    ) {
      let key_in_tile = tile_vector / ${te}u;
      let vector =
        tile_vector - key_in_tile * ${te}u;
      let key_row = batch * params.frames + tile_start + key_in_tile;
      value_tile[tile_vector] =
        qkv[
          key_row * ${Fa}u
          + ${Xr * 2}u
          + head_vector_offset
          + vector
        ];
    }
    workgroupBarrier();
    if (output_lane && output_query < valid) {
      for (
        var key_in_tile = 0u;
        key_in_tile < tile_keys;
        key_in_tile += 1u
      ) {
        let probability =
          scores[
            output_query_slot * ${ke}u
            + tile_start
            + key_in_tile
          ];
        let value = vec4<f32>(
          value_tile[
            key_in_tile * ${te}u + output_vector
          ]
        );
        output_value = fma(
          vec4<f32>(probability),
          value,
          output_value
        );
      }
    }
    workgroupBarrier();
  }

  if (output_lane && output_query < params.frames) {
    let row = batch * params.frames + output_query;
    context[
      row * ${Xr}u
      + head_vector_offset
      + output_vector
    ] = select(
      vec4<f16>(0.0h),
      vec4<f16>(output_value),
      output_query < valid
    );
  }
}
`, Jc = ii(tn);
let Wa, Lo;
function ed(e = J) {
	return e.kernelBackend === "portable" ? (Wa ??= ad(tn), e.precision === "fp16" ? Wa : (Lo ??= ii(Wa), Lo)) : e.precision === "fp16" ? tn : Jc;
}
function td(e = J) {
	return e.precision === "fp16" ? Yc : Xc;
}
function ii(e) {
	let t = rd(e);
	return t = At(t, `var<workgroup> value_tile: array<
  vec4<f32>,
  ${Vt * te}
>;`, `var<workgroup> value_tile: array<
  vec4<f32>,
  ${Na * te}
>;`), t = At(t, `tile_start += ${Vt}u`, `tile_start += ${Na}u`), At(t, `let tile_keys = min(${Vt}u, valid - tile_start);`, `let tile_keys = min(${Na}u, valid - tile_start);`);
}
function rd(e) {
	return e.replace(`enable f16;
`, "").replaceAll("f16", "f32").replaceAll("0.0h", "0.0");
}
function ad(e) {
	let t = At(e, `enable subgroups;
`, "");
	t = At(t, `var<workgroup> subgroup_partials: array<f32, ${Ht}>;
var<workgroup> valid_shared: u32;
var<workgroup> reduction_shared: f32;`, `var<workgroup> reduction_a: vec4<f32>;
var<workgroup> reduction_b: vec4<f32>;
var<workgroup> valid_shared: u32;`), t = At(t, `  @builtin(local_invocation_index) lane: u32,
  @builtin(subgroup_invocation_id) subgroup_lane: u32,
  @builtin(subgroup_id) subgroup_slot: u32,
  @builtin(subgroup_size) subgroup_size: u32,
  @builtin(workgroup_id) group: vec3<u32>,`, `  @builtin(local_invocation_index) lane: u32,
  @builtin(workgroup_id) group: vec3<u32>,`), t = At(t, `  workgroupBarrier();
  if (subgroup_size != ${dt}u) {
    return;
  }
  let valid = workgroupUniformLoad(&valid_shared);`, `  workgroupBarrier();
  let valid = workgroupUniformLoad(&valid_shared);`);
	const r = `  for (
    var query_slot = 0u;
    query_slot < ${ge}u;
    query_slot += 1u
  ) {
    let score_index = query_slot * ${ke}u + lane;`, a = t.indexOf(r), n = t.indexOf(`
  let output_lane =`, a);
	if (a < 0 || n < 0) throw new Error("Unable to construct portable attention softmax");
	const o = `  // Preserve every raw score while all six query reductions run together.
  for (
    var query_slot = 0u;
    query_slot < ${ge}u;
    query_slot += 1u
  ) {
    scores[query_slot * ${ke}u + lane] =
      query_scores[query_slot];
  }
  // query_u/query_v are no longer read after score production. Wait for every
  // lane before reusing them as two vec4 reduction records per key lane.
  workgroupBarrier();
  query_u[lane] = vec4<f32>(
    query_scores[0u],
    query_scores[1u],
    query_scores[2u],
    query_scores[3u]
  );
  query_v[lane] = vec4<f32>(
    query_scores[4u],
    query_scores[5u],
    -3.402823466e+38,
    -3.402823466e+38
  );
  workgroupBarrier();

  let virtual_lane = lane & ${dt - 1}u;
  for (var offset = 1u; offset < ${dt}u; offset *= 2u) {
    if ((virtual_lane & (offset * 2u - 1u)) == 0u) {
      query_u[lane] = max(query_u[lane], query_u[lane + offset]);
      query_v[lane] = max(query_v[lane], query_v[lane + offset]);
    }
    workgroupBarrier();
  }
  if (lane == 0u) {
    var maximum_a = vec4<f32>(-3.402823466e+38);
    var maximum_b = vec4<f32>(-3.402823466e+38);
    for (
      var virtual_group = 0u;
      virtual_group < ${Ht}u;
      virtual_group += 1u
    ) {
      let base = virtual_group * ${dt}u;
      maximum_a = max(maximum_a, query_u[base]);
      maximum_b = max(maximum_b, query_v[base]);
    }
    reduction_a = maximum_a;
    reduction_b = maximum_b;
  }
  workgroupBarrier();
  let maximum_a = workgroupUniformLoad(&reduction_a);
  let maximum_b = workgroupUniformLoad(&reduction_b);

  for (
    var query_slot = 0u;
    query_slot < ${ge}u;
    query_slot += 1u
  ) {
    var maximum = 0.0;
    if (query_slot < 4u) {
      maximum = maximum_a[query_slot];
    } else {
      maximum = maximum_b[query_slot - 4u];
    }
    var exponential = 0.0;
    if (lane < valid) {
      exponential = exp(
        scores[query_slot * ${ke}u + lane] - maximum
      );
    }
    query_scores[query_slot] = exponential;
    scores[query_slot * ${ke}u + lane] = exponential;
  }
  query_u[lane] = vec4<f32>(
    query_scores[0u],
    query_scores[1u],
    query_scores[2u],
    query_scores[3u]
  );
  query_v[lane] = vec4<f32>(
    query_scores[4u],
    query_scores[5u],
    0.0,
    0.0
  );
  workgroupBarrier();

  for (var offset = 1u; offset < ${dt}u; offset *= 2u) {
    if ((virtual_lane & (offset * 2u - 1u)) == 0u) {
      query_u[lane] += query_u[lane + offset];
      query_v[lane] += query_v[lane + offset];
    }
    workgroupBarrier();
  }
  if (lane == 0u) {
    var sum_a = vec4<f32>(0.0);
    var sum_b = vec4<f32>(0.0);
    for (
      var virtual_group = 0u;
      virtual_group < ${Ht}u;
      virtual_group += 1u
    ) {
      let base = virtual_group * ${dt}u;
      sum_a += query_u[base];
      sum_b += query_v[base];
    }
    reduction_a = vec4<f32>(1.0) / sum_a;
    reduction_b = vec4<f32>(
      1.0 / sum_b.x,
      1.0 / sum_b.y,
      0.0,
      0.0
    );
  }
  workgroupBarrier();
  let inverse_a = workgroupUniformLoad(&reduction_a);
  let inverse_b = workgroupUniformLoad(&reduction_b);
  for (
    var query_slot = 0u;
    query_slot < ${ge}u;
    query_slot += 1u
  ) {
    var inverse_sum = 0.0;
    if (query_slot < 4u) {
      inverse_sum = inverse_a[query_slot];
    } else {
      inverse_sum = inverse_b[query_slot - 4u];
    }
    scores[query_slot * ${ke}u + lane] =
      query_scores[query_slot] * inverse_sum;
  }
  workgroupBarrier();
`;
	return t = t.slice(0, a) + o + t.slice(n), t;
}
function At(e, t, r) {
	if (!e.includes(t)) throw new Error(`Unable to construct FP32 attention shader: ${t}`);
	return e.replace(t, r);
}
const bt = 1024, ui = 2048;
const nd = "kernel-channel-vec4", Mo = "channel", Ke = 8, er = 16, li = Ke * er, ci = bt / 4, od = ui / 4, sd = Math.floor(9 / 2), rn = 24 * Ke, an = rn * 4 * Float32Array.BYTES_PER_ELEMENT;
function id(e, t = J) {
	xo(e.batchSize, "batchSize"), xo(e.frames, "frames");
	const r = Ot([e.batchSize, e.frames], "Conformer rows"), a = dd(t);
	return {
		...e,
		rows: r,
		inputByteLength: Ot([
			r,
			ui,
			a
		], "Conformer pointwise input bytes"),
		outputByteLength: Ot([
			r,
			bt,
			a
		], "Conformer convolution output bytes"),
		validLengthsByteLength: Ot([e.batchSize, Uint32Array.BYTES_PER_ELEMENT], "Conformer valid-length bytes"),
		depthwiseWeightByteLength: Ot([
			9,
			bt,
			a
		], "Conformer depthwise weight bytes"),
		affineByteLength: Ot([bt, Float32Array.BYTES_PER_ELEMENT], "Conformer folded batch norm bytes"),
		workgroups: [
			Math.ceil(ci / Ke),
			Math.ceil(e.frames / er),
			e.batchSize
		],
		workgroupStorageBytes: an
	};
}
var ud = class {
	label;
	result;
	pipeline;
	bindGroup;
	workgroups;
	destroyed = !1;
	constructor(e, t, r, a, n) {
		this.label = e, this.result = t, this.pipeline = r, this.bindGroup = a, this.workgroups = n;
	}
	encode(e, t, r) {
		if (this.destroyed) throw new Error(`${this.label} was destroyed`);
		const a = r?.batchSize ?? this.workgroups[2];
		if (!Number.isSafeInteger(a) || a <= 0 || a > this.workgroups[2]) throw new RangeError(`${this.label} active batch must be in [1, ${this.workgroups[2]}]`);
		const n = e.beginComputePass(t === void 0 ? { label: this.label } : {
			label: this.label,
			timestampWrites: t
		});
		n.setPipeline(this.pipeline), n.setBindGroup(0, this.bindGroup), n.dispatchWorkgroups(this.workgroups[0], this.workgroups[1], a), n.end();
	}
	destroy() {
		this.destroyed || (this.destroyed = !0);
	}
}, Co = class di {
	device;
	arena;
	pipeline;
	layout;
	parameterPool;
	executionProfile;
	destroyed = !1;
	constructor(t, r, a, n, o, s) {
		this.device = t, this.arena = r, this.pipeline = a, this.layout = n, this.parameterPool = o, this.executionProfile = s;
	}
	get uniformParameterPoolBytes() {
		return this.parameterPool.byteLength;
	}
	get uniformParameterPoolUsedSlots() {
		return this.parameterPool.usedSlots;
	}
	static async create(t, r, a, n = J) {
		ld(t, n);
		const o = n.precision === "fp16" ? "parakeet-conformer-conv" : "parakeet-conformer-conv-fp32", s = t.createBindGroupLayout({
			label: "parakeet-conformer-conv-bindings",
			entries: [
				Ft(0, !1),
				Ft(1, !0),
				Ft(2, !0),
				Ft(3, !0),
				Ft(4, !1),
				Ft(5, !1),
				{
					binding: 6,
					visibility: GPUShaderStage.COMPUTE,
					buffer: { type: "uniform" }
				}
			]
		}), i = t.createShaderModule({
			label: o,
			code: fd(n)
		}), u = (await i.getCompilationInfo()).messages.filter((d) => d.type === "error");
		if (u.length > 0) throw new Error(`Conformer convolution WGSL failed: ${u.map((d) => d.message).join("; ")}`);
		const l = await t.createComputePipelineAsync({
			label: o,
			layout: t.createPipelineLayout({ bindGroupLayouts: [s] }),
			compute: {
				module: i,
				entryPoint: "main"
			}
		}), c = new tr(t, 16, a, "parakeet-conformer-conv-parameter-pool");
		return new di(t, r, l, s, c, n);
	}
	createDispatch(t) {
		const r = id(t, this.executionProfile);
		Ga(t.pointwiseInput, r.inputByteLength, "pointwise input", t.label), Ga(t.output, r.outputByteLength, "output", t.label), Ga(t.validLengths, r.validLengthsByteLength, "valid lengths", t.label), qa(t.depthwiseWeights, this.executionProfile.precision === "fp16" ? "float16" : "float32", [9, bt], nd, r.depthwiseWeightByteLength, `${t.label} depthwise weights`), qa(t.batchNormScale, "float32", [bt], Mo, r.affineByteLength, `${t.label} folded batch norm scale`), qa(t.batchNormShift, "float32", [bt], Mo, r.affineByteLength, `${t.label} folded batch norm shift`), cd(this.device, r.workgroups, t.label);
		const a = this.parameterPool.bindingFor(t.label, new Uint32Array([
			t.batchSize,
			t.frames,
			ci,
			od
		])), n = this.device.createBindGroup({
			label: `${t.label}-bindings`,
			layout: this.layout,
			entries: [
				{
					binding: 0,
					resource: this.arena.binding(t.pointwiseInput)
				},
				{
					binding: 1,
					resource: t.depthwiseWeights.binding
				},
				{
					binding: 2,
					resource: t.batchNormScale.binding
				},
				{
					binding: 3,
					resource: t.batchNormShift.binding
				},
				{
					binding: 4,
					resource: this.arena.binding(t.output)
				},
				{
					binding: 5,
					resource: this.arena.binding(t.validLengths)
				},
				{
					binding: 6,
					resource: a
				}
			]
		});
		return new ud(t.label, {
			output: t.output,
			rows: r.rows,
			channels: bt
		}, this.pipeline, n, r.workgroups);
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.parameterPool.destroy());
	}
};
function ld(e, t) {
	if (t.precision === "fp16" && !e.features.has("shader-f16")) throw new Error("Parakeet Conformer convolution requires WebGPU shader-f16");
	if (e.limits.maxComputeInvocationsPerWorkgroup < li || e.limits.maxComputeWorkgroupSizeX < Ke || e.limits.maxComputeWorkgroupSizeY < er) throw new Error(`Parakeet Conformer convolution requires a ${Ke}x${er} workgroup`);
	if (e.limits.maxComputeWorkgroupStorageSize < an) throw new Error(`Parakeet Conformer convolution requires ${an} workgroup bytes`);
}
function cd(e, t, r) {
	const a = e.limits.maxComputeWorkgroupsPerDimension;
	if (t.some((n) => n > a)) throw new RangeError(`${r} dispatch exceeds maxComputeWorkgroupsPerDimension`);
}
function Ga(e, t, r, a) {
	if (e.byteLength < t) throw new RangeError(`${a} ${r} needs ${t} bytes; arena slice has ${e.byteLength}`);
}
function qa(e, t, r, a, n, o) {
	const s = e.runtimeRecord, i = r.length === 2 ? [
		r[0],
		r[1] / 4,
		4
	] : r;
	if (s.dtype !== t || s.layout !== a || s.byteLength !== n || !Io(s.logicalShape, r) || !Io(s.storageShape, i)) throw new Error(`${o} must be ${t} ${a} logical [${r.join(",")}], storage [${i.join(",")}], ${n} bytes`);
}
function dd(e) {
	return e.precision === "fp16" ? 2 : 4;
}
function Io(e, t) {
	return e.length === t.length && e.every((r, a) => r === t[a]);
}
function Ot(e, t) {
	const r = e.reduce((a, n) => a * n, 1);
	if (!Number.isSafeInteger(r) || r <= 0) throw new RangeError(`${t} exceeds the safe integer range`);
	return r;
}
function xo(e, t) {
	if (!Number.isSafeInteger(e) || e <= 0) throw new RangeError(`${t} must be a positive integer`);
}
function Ft(e, t) {
	return {
		binding: e,
		visibility: GPUShaderStage.COMPUTE,
		buffer: { type: t ? "read-only-storage" : "storage" }
	};
}
const hi = `
enable f16;

struct Params {
  batch_size: u32,
  frames: u32,
  channel_vectors: u32,
  input_vectors_per_row: u32,
};

@group(0) @binding(0) var<storage, read_write> pointwise_input: array<vec4<f16>>;
@group(0) @binding(1) var<storage, read> depthwise_weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> batch_norm_scale: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> batch_norm_shift: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> output: array<vec4<f16>>;
@group(0) @binding(5) var<storage, read_write> valid_lengths: array<u32>;
@group(0) @binding(6) var<uniform> params: Params;

var<workgroup> glu_tile: array<vec4<f32>, ${rn}>;

fn sigmoid(value: vec4<f32>) -> vec4<f32> {
  let bounded = clamp(value, vec4<f32>(-20.0), vec4<f32>(20.0));
  return vec4<f32>(1.0) / (vec4<f32>(1.0) + exp(-bounded));
}

@compute @workgroup_size(${Ke}, ${er}, 1)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(local_invocation_index) local_index: u32,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let channel_vector_base = group.x * ${Ke}u;
  let frame_base = group.y * ${er}u;

  for (
    var item = local_index;
    item < ${rn}u;
    item += ${li}u
  ) {
    let tile_frame = item / ${Ke}u;
    let tile_channel = item % ${Ke}u;
    let channel_vector = channel_vector_base + tile_channel;
    let signed_frame =
      i32(frame_base + tile_frame) - ${sd};
    var glu = vec4<f32>(0.0);
    if (
      group.z < params.batch_size &&
      signed_frame >= 0 &&
      signed_frame < i32(params.frames) &&
      signed_frame < i32(valid_lengths[group.z]) &&
      channel_vector < params.channel_vectors
    ) {
      let row = group.z * params.frames + u32(signed_frame);
      let row_base = row * params.input_vectors_per_row;
      let value = vec4<f32>(
        pointwise_input[row_base + channel_vector]
      );
      let gate = vec4<f32>(
        pointwise_input[
          row_base + params.channel_vectors + channel_vector
        ]
      );
      glu = value * sigmoid(gate);
    }
    glu_tile[item] = glu;
  }
  workgroupBarrier();

  let frame = frame_base + local_id.y;
  let channel_vector = channel_vector_base + local_id.x;
  if (
    group.z >= params.batch_size ||
    frame >= params.frames ||
    channel_vector >= params.channel_vectors
  ) {
    return;
  }

  var sum = vec4<f32>(0.0);
  for (
    var kernel_index = 0u;
    kernel_index < 9u;
    kernel_index += 1u
  ) {
    let shared_index =
      (local_id.y + kernel_index) * ${Ke}u
      + local_id.x;
    let weight_index =
      kernel_index * params.channel_vectors + channel_vector;
    sum = fma(
      glu_tile[shared_index],
      vec4<f32>(depthwise_weights[weight_index]),
      sum
    );
  }

  let affine =
    sum * batch_norm_scale[channel_vector]
    + batch_norm_shift[channel_vector];
  let activated = affine * sigmoid(affine);
  let output_row = group.z * params.frames + frame;
  output[output_row * params.channel_vectors + channel_vector] =
    vec4<f16>(activated);
}
`, hd = pd(hi);
function fd(e = J) {
	return e.precision === "fp16" ? hi : hd;
}
function pd(e) {
	return e.replace(`enable f16;
`, "").replaceAll("f16", "f32").replaceAll("0.0h", "0.0");
}
const oa = 256, _d = [
	[5, De],
	[5, at],
	[6, at]
], md = [
	[5, ze],
	[5, nt],
	[6, nt]
];
function fi(e, t) {
	if (!Number.isSafeInteger(e) || e <= 0 || !Number.isSafeInteger(t) || t <= 0) throw new RangeError("Palette parameter pool geometry must be positive integers");
	const r = e * (Math.ceil(16 / t) * t);
	if (!Number.isSafeInteger(r)) throw new RangeError("Palette parameter pool is too large");
	return r;
}
var pi = class {
	device;
	slotCapacity;
	executionProfile;
	byteLength;
	slotStride;
	buffer;
	bindings = /* @__PURE__ */ new Map();
	destroyed = !1;
	constructor(e, t, r, a = J) {
		this.device = e, this.slotCapacity = t, this.executionProfile = a;
		const n = e.limits.minUniformBufferOffsetAlignment;
		this.byteLength = fi(t, n), this.slotStride = this.byteLength / this.slotCapacity, this.buffer = e.createBuffer({
			label: r,
			size: this.byteLength,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
		});
	}
	get usedSlots() {
		return this.bindings.size;
	}
	bindingFor(e) {
		if (this.destroyed) throw new Error("Palette parameter pool was destroyed");
		gi(e, this.executionProfile);
		const t = bd(e), r = this.bindings.get(t);
		if (r !== void 0) return r;
		if (this.bindings.size >= this.slotCapacity) throw new Error(`Palette parameter pool exceeds ${this.slotCapacity} slots`);
		const a = this.bindings.size * this.slotStride;
		this.device.queue.writeBuffer(this.buffer, a, gd(e));
		const n = {
			buffer: this.buffer,
			offset: a,
			size: 16
		};
		return this.bindings.set(t, n), n;
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.bindings.clear(), this.buffer.destroy());
	}
}, _i = class mi {
	device;
	layout;
	pipelines;
	executionProfile;
	constructor(t, r, a, n) {
		this.device = t, this.layout = r, this.pipelines = a, this.executionProfile = n;
	}
	static async create(t, r = J) {
		if (r.precision === "fp16" && !t.features.has("shader-f16")) throw new Error("Palette expansion requires WebGPU shader-f16");
		if (t.limits.maxComputeInvocationsPerWorkgroup < oa) throw new Error(`Palette expansion requires ${oa} workgroup lanes`);
		const a = t.createBindGroupLayout({
			label: "parakeet-palette-expansion-bindings",
			entries: [
				Da(0, !0),
				Da(1, !0),
				Da(2, !1),
				{
					binding: 3,
					visibility: GPUShaderStage.COMPUTE,
					buffer: { type: "uniform" }
				}
			]
		}), n = t.createPipelineLayout({ bindGroupLayouts: [a] }), o = r.precision === "fp16" ? _d : md, s = await Promise.all(o.map(async ([i, u]) => [No(i, u), await wd(t, n, i, u, r)]));
		return new mi(t, a, new Map(s), r);
	}
	createPooledDispatch(t, r) {
		gi(t, this.executionProfile);
		const a = r.offset ?? 0;
		if (r.size !== 16 || a % this.device.limits.minUniformBufferOffsetAlignment !== 0) throw new Error(`${t.label} has an invalid pooled parameter binding`);
		return this.createBoundDispatch(t, r);
	}
	createBoundDispatch(t, r) {
		const a = this.device.createBindGroup({
			label: `${t.label}-bindings`,
			layout: this.layout,
			entries: [
				{
					binding: 0,
					resource: t.source
				},
				{
					binding: 1,
					resource: t.palette
				},
				{
					binding: 2,
					resource: t.target
				},
				{
					binding: 3,
					resource: r
				}
			]
		}), n = t.paletteBits === 5 ? 32 : 16, o = Math.ceil(t.scalarCount / n / oa), s = this.pipelines.get(No(t.paletteBits, t.runtimeLayout));
		if (s === void 0) throw new Error(`${t.label} has unsupported expanded layout ` + t.runtimeLayout);
		let i = !1;
		return {
			label: t.label,
			encode(u) {
				if (i) throw new Error(`${t.label} palette dispatch was destroyed`);
				const l = u.beginComputePass({ label: t.label });
				l.setPipeline(s), l.setBindGroup(0, a), l.dispatchWorkgroups(o), l.end();
			},
			destroy() {
				i || (i = !0);
			}
		};
	}
};
function gd(e) {
	return new Uint32Array([
		e.scalarCount,
		e.columns,
		e.paletteGroupColumns,
		e.paletteGroups
	]);
}
function bd(e) {
	return [
		e.paletteBits,
		e.runtimeLayout,
		e.scalarCount,
		e.columns,
		e.paletteGroupColumns,
		e.paletteGroups
	].join(":");
}
function gi(e, t) {
	const r = e.paletteBits === 5 ? 32 : 16, a = e.paletteBits === 5 ? 5 : 3, n = 1 << e.paletteBits, o = e.scalarCount / r * a * Uint32Array.BYTES_PER_ELEMENT, s = e.paletteGroups * n * Oo(t), i = e.scalarCount * Oo(t);
	if (!Number.isSafeInteger(e.scalarCount) || e.scalarCount <= 0 || e.scalarCount % r !== 0 || !Number.isSafeInteger(e.columns) || e.columns <= 0 || e.scalarCount % e.columns !== 0 || !Number.isSafeInteger(e.paletteGroupColumns) || e.paletteGroupColumns <= 0 || e.columns % e.paletteGroupColumns !== 0 || !Number.isSafeInteger(e.paletteGroups) || e.paletteGroups <= 0 || e.paletteGroupColumns * e.paletteGroups !== e.columns || e.source.size !== o || e.palette.size !== s || e.target.size !== i) throw new Error(`${e.label} has invalid transient palette geometry`);
	if (t.precision === "fp16" ? !Ed(e.runtimeLayout) : !vd(e.runtimeLayout)) throw new Error(`${e.label} has a mismatched palette execution layout`);
	if (wi(e.runtimeLayout)) {
		const u = e.scalarCount / e.columns, l = sa(e.runtimeLayout);
		if (u % 32 !== 0 || e.columns % l !== 0) throw new Error(`${e.label} has invalid tile-major geometry`);
	}
}
async function wd(e, t, r, a, n) {
	const o = n.precision === "fp16" ? `parakeet-palette${r}-${a}-expansion` : `parakeet-palette${r}-${a}-fp32-expansion`, s = e.createShaderModule({
		label: o,
		code: n.precision === "fp16" ? yd(r, a) : Sd(r, a)
	}), i = (await s.getCompilationInfo()).messages.filter((u) => u.type === "error");
	if (i.length > 0) throw new Error(`${o} WGSL failed: ` + i.map((u) => `${u.lineNum}:${u.linePos} ${u.message}`).join("; "));
	return e.createComputePipelineAsync({
		label: o,
		layout: t,
		compute: {
			module: s,
			entryPoint: "main"
		}
	});
}
function Oo(e) {
	return e.precision === "fp16" ? Uint16Array.BYTES_PER_ELEMENT : Float32Array.BYTES_PER_ELEMENT;
}
function yd(e, t) {
	return bi(e, t, "f16");
}
function Sd(e, t) {
	return bi(e, t, "f32");
}
function bi(e, t, r) {
	if (e === 6 && Fo(t)) throw new Error("The fixed runtime has no row-major palette6 matrix");
	const a = e === 5 ? 32 : 16, n = e === 5 ? 5 : 3, o = 1 << e, s = o - 1, i = Array.from({ length: n }, (c, d) => `  let word${d} = palette_indices[word_base + ${d}u];`).join(`
`), u = (c) => {
		const d = c * e, h = Math.floor(d / 32), f = d % 32;
		return f + e <= 32 ? `((word${h} >> ${f}u) & ${s}u)` : `(((word${h} >> ${f}u) | (word${h + 1} << ${32 - f}u)) & ${s}u)`;
	}, l = Array.from({ length: a / 4 }, (c, d) => {
		const h = Array.from({ length: 4 }, (p, _) => {
			const b = d * 4 + _;
			return `palette_value(palette_base + ${u(b)})`;
		}), f = d * 4;
		return `  dequantized[${Fo(t) ? `scalar_base / 4u + ${d}u` : `tile_major_vector(scalar_base + ${f}u)`}] = vec4<${r}>(${h.join(", ")});`;
	}).join(`
`);
	return `
${r === "f16" ? `enable f16;

` : ""}struct Params {
  scalar_count: u32,
  columns: u32,
  palette_group_columns: u32,
  palette_groups: u32,
};

@group(0) @binding(0) var<storage, read> palette_indices: array<u32>;
@group(0) @binding(1) var<storage, read> palette_values: array<vec4<${r}>>;
@group(0) @binding(2) var<storage, read_write> dequantized: array<vec4<${r}>>;
@group(0) @binding(3) var<uniform> params: Params;

fn palette_group(scalar_index: u32) -> u32 {
  let column = scalar_index % params.columns;
  return min(
    column / params.palette_group_columns,
    params.palette_groups - 1u
  );
}

fn palette_value(element: u32) -> ${r} {
  return palette_values[element / 4u][element & 3u];
}
${wi(t) ? `
fn tile_major_vector(scalar_index: u32) -> u32 {
  let inner = params.scalar_count / params.columns;
  let k = scalar_index / params.columns;
  let n = scalar_index % params.columns;
  let n_tile = n / ${sa(t)}u;
  let k_tile = k / 32u;
  let k_tiles = inner / 32u;
  let k_in_tile = k % 32u;
  let n_in_tile = n % ${sa(t)}u;
  return (
    ((n_tile * k_tiles + k_tile) * 32u + k_in_tile) *
      ${sa(t)}u + n_in_tile
  ) / 4u;
}
` : ""}

@compute @workgroup_size(${oa}, 1, 1)
fn main(@builtin(global_invocation_id) global: vec3<u32>) {
  let group = global.x;
  let scalar_base = group * ${a}u;
  if (scalar_base >= params.scalar_count) {
    return;
  }
  let word_base = group * ${n}u;
  let palette_base =
    palette_group(scalar_base) * ${o}u;
${i}
${l}
}
`;
}
function Ed(e) {
	return e === "k-by-output-row-major-f16" || e === "n256-k32-tile-major-f16";
}
function vd(e) {
	return e === "k-by-output-row-major-f32" || e === "n128-k32-tile-major-f32";
}
function Fo(e) {
	return e === "k-by-output-row-major-f16" || e === "k-by-output-row-major-f32";
}
function wi(e) {
	return e === "n256-k32-tile-major-f16" || e === "n128-k32-tile-major-f32";
}
function sa(e) {
	if (e === "n128-k32-tile-major-f32") return 128;
	if (e === "n256-k32-tile-major-f16") return 256;
	throw new Error(`Runtime layout ${e} is not tile-major`);
}
function No(e, t) {
	return `${e}:${t}`;
}
function Da(e, t) {
	return {
		binding: e,
		visibility: GPUShaderStage.COMPUTE,
		buffer: { type: t ? "read-only-storage" : "storage" }
	};
}
const rr = 32, Z = 4, yi = 256 / Z, Qr = yi / rr, Kt = 256 / 8, Sr = 32 * Kt, Si = 8650752;
const kd = Sr * 4 * Uint32Array.BYTES_PER_ELEMENT, Ei = Object.freeze({
	tileRows: 48,
	tileColumns: 128,
	tileInner: 128,
	workgroupSize: 128
}), vi = Object.freeze({
	tileRows: 48,
	tileColumns: 128,
	tileInner: 32,
	workgroupSize: 128
}), ki = Object.freeze({
	tileRows: 40,
	tileColumns: 128,
	tileInner: 128,
	workgroupSize: 128
}), Pi = Object.freeze({
	tileRows: 36,
	tileColumns: 128,
	tileInner: 128,
	workgroupSize: 128
}), $i = Object.freeze({
	tileRows: 32,
	tileColumns: 128,
	tileInner: 32,
	workgroupSize: 128
}), Pd = 12288, $d = 20480, Rd = "bitcast-vec2-u32-to-vec4-f16", nn = "native-vec4-f16-storage", Bd = `
enable f16;

@group(0) @binding(0) var<storage, read_write>
  probe_output: array<vec4<f16>>;

@compute @workgroup_size(1, 1, 1)
fn main() {
  let packed = vec2<u32>(0u);
  probe_output[0] = bitcast<vec4<f16>>(packed);
}
`;
function Ad(e) {
	return fi(9, e);
}
const Ri = Ai(32, 128), Bi = Ai(48, 192);
function Ai(e, t) {
	const r = t / rr, a = e / r;
	if (!Number.isSafeInteger(r) || r <= 0 || !Number.isSafeInteger(a) || a !== 8) throw new Error(`Invalid scalar GEMM geometry M${e}/WG${t}`);
	return {
		tileRows: e,
		workgroupSize: t,
		subgroupCount: r,
		rowsPerSubgroup: a
	};
}
function Ti(e) {
	if (e === "n256-k32-tile-major-f16") return Ri;
	if (e === "k-by-output-row-major-f16") return Bi;
	throw new Error(`Unsupported scalar GEMM weight layout ${e}`);
}
const Uo = [
	{
		label: "encoder-layer-ff-expand",
		rows: 7520,
		inner: 1024,
		columns: 4096,
		activation: "silu",
		hasBias: !1,
		residualScale: null,
		weightLayout: at
	},
	{
		label: "encoder-layer-ff-contract",
		rows: 7520,
		inner: 4096,
		columns: 1024,
		activation: "none",
		hasBias: !1,
		residualScale: .5,
		weightLayout: at
	},
	{
		label: "encoder-layer-attention-qkv",
		rows: 7520,
		inner: 1024,
		columns: 3072,
		activation: "none",
		hasBias: !1,
		residualScale: null,
		weightLayout: at
	},
	{
		label: "encoder-layer-residual-1024",
		rows: 7520,
		inner: 1024,
		columns: 1024,
		activation: "none",
		hasBias: !1,
		residualScale: 1,
		weightLayout: at
	},
	{
		label: "encoder-layer-convolution-expand",
		rows: 7520,
		inner: 1024,
		columns: 2048,
		activation: "none",
		hasBias: !1,
		residualScale: null,
		weightLayout: at
	},
	{
		label: "encoder-projector",
		rows: 7520,
		inner: 1024,
		columns: 640,
		activation: "none",
		hasBias: !0,
		residualScale: null,
		weightLayout: De
	},
	{
		label: "subsampling-pointwise3",
		rows: 12032,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: De
	},
	{
		label: "subsampling-pointwise3-b2",
		rows: 24064,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: De
	},
	{
		label: "subsampling-pointwise3-b3",
		rows: 36096,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: De
	},
	{
		label: "subsampling-pointwise6",
		rows: 3008,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: De
	},
	{
		label: "subsampling-pointwise6-b2",
		rows: 6016,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: De
	},
	{
		label: "subsampling-pointwise6-b3",
		rows: 9024,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: De
	},
	{
		label: "subsampling-flatten-project",
		rows: 188,
		inner: 4096,
		columns: 1024,
		activation: "none",
		hasBias: !0,
		residualScale: null,
		weightLayout: De
	},
	{
		label: "subsampling-flatten-project-b2",
		rows: 376,
		inner: 4096,
		columns: 1024,
		activation: "none",
		hasBias: !0,
		residualScale: null,
		weightLayout: De
	},
	{
		label: "subsampling-flatten-project-b3",
		rows: 564,
		inner: 4096,
		columns: 1024,
		activation: "none",
		hasBias: !0,
		residualScale: null,
		weightLayout: De
	}
];
var Td = class {
	label;
	output;
	pipeline;
	bindGroup;
	workgroups;
	rows;
	inner;
	columns;
	weightLayout;
	kernelBackend;
	preparation;
	destroyed = !1;
	constructor(e, t, r, a, n, o, s, i, u, l, c) {
		this.label = e, this.output = t, this.pipeline = r, this.bindGroup = a, this.workgroups = n, this.rows = o, this.inner = s, this.columns = i, this.weightLayout = u, this.kernelBackend = l, this.preparation = c;
	}
	encode(e, t, r) {
		if (this.destroyed) throw new Error(`${this.label} was destroyed`);
		this.preparation?.encode(e);
		let a = this.workgroups;
		if (r !== void 0) {
			const o = r.rows;
			if (!Number.isSafeInteger(o) || o <= 0 || o > this.rows) throw new RangeError(`${this.label} active rows must be in [1, ${this.rows}]`);
			a = this.kernelBackend === "subgroups" ? $n(o, this.inner, this.columns, this.weightLayout).workgroups : ar(o, this.inner, this.columns, this.weightLayout).workgroups;
		}
		const n = e.beginComputePass(t === void 0 ? { label: this.label } : {
			label: this.label,
			timestampWrites: t
		});
		n.setBindGroup(0, this.bindGroup), Li(a) && (n.setPipeline(this.pipeline), n.dispatchWorkgroups(...a)), n.end();
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.preparation?.destroy());
	}
};
function Li(e) {
	return e[0] > 0 && e[1] > 0 && e[2] > 0;
}
var za = class Mi {
	device;
	arena;
	specializedPipelines;
	paletteExpander;
	paletteParameterPool;
	dequantizedWeightScratch;
	executionProfile;
	portableLoadEncoding;
	destroyed = !1;
	transientPaletteDispatchCountValue = 0;
	transientPaletteExpandedBytesValue = 0;
	constructor(t, r, a, n, o, s, i, u) {
		this.device = t, this.arena = r, this.specializedPipelines = a, this.paletteExpander = n, this.paletteParameterPool = o, this.dequantizedWeightScratch = s, this.executionProfile = i, this.portableLoadEncoding = u;
	}
	get transientPaletteParameterBytes() {
		return this.paletteParameterPool.byteLength;
	}
	get transientPaletteParameterUsedSlots() {
		return this.paletteParameterPool.usedSlots;
	}
	get transientPaletteDispatchCount() {
		return this.transientPaletteDispatchCountValue;
	}
	get transientPaletteExpandedBytes() {
		return this.transientPaletteExpandedBytesValue;
	}
	static async create(t, r, a = J, n) {
		if (a.precision !== "fp16") throw new Error("Parakeet FP16 GEMM requires an FP16 execution profile");
		if (!t.features.has("shader-f16")) throw new Error("Parakeet GEMM requires WebGPU shader-f16");
		if (a.kernelBackend === "subgroups" && !t.features.has("subgroups")) throw new Error("Parakeet GEMM requires WebGPU subgroups");
		if (a.kernelBackend === "subgroups" && n !== void 0) throw new Error("A diagnostic portable FP16 load encoding requires the portable backend");
		const o = a.kernelBackend === "subgroups" ? Math.max(Ri.workgroupSize, Bi.workgroupSize) : Math.max(Ei.workgroupSize, vi.workgroupSize);
		if (t.limits.maxComputeInvocationsPerWorkgroup < o || t.limits.maxComputeWorkgroupSizeX < o) throw new Error(`Parakeet GEMM requires ${o} workgroup lanes`);
		const s = a.kernelBackend === "subgroups" ? kd : Pd;
		if (t.limits.maxComputeWorkgroupStorageSize < s) throw new Error(`Parakeet GEMM requires ${s} bytes of workgroup storage`);
		const i = a.kernelBackend === "portable" ? n ?? await Cd(t) : null, [u, l] = await Promise.all([Ld(t, a.kernelBackend, i), _i.create(t, a)]), c = t.createBuffer({
			label: "parakeet-transient-palette-weight-scratch",
			size: Si,
			usage: GPUBufferUsage.STORAGE
		});
		try {
			const d = new pi(t, 9, "parakeet-transient-palette-parameter-pool", a);
			return new Mi(t, r, u, l, d, c, a, i);
		} catch (d) {
			throw c.destroy(), d;
		}
	}
	createDispatch(t) {
		if (this.destroyed) throw new Error("Parakeet GEMM kernel was destroyed");
		Wo(t);
		const r = Go(this.specializedPipelines, t);
		qo(t, r.specialization);
		const a = this.executionProfile.kernelBackend === "subgroups" ? $n(t.rows, t.inner, t.columns, r.specialization.weightLayout) : ar(t.rows, t.inner, t.columns, r.specialization.weightLayout), n = t.bias?.binding ?? (t.residual === void 0 ? void 0 : this.arena.binding(t.residual)), o = Ae(t.b.runtimeRecord.layout);
		let s;
		try {
			const i = t.preparedPaletteWeight, u = i === void 0 ? this.createInlinePaletteWeight(t, r.specialization, o) : this.requirePreparedPaletteWeight(t, r.specialization, i);
			s = u.preparation;
			const l = this.device.createBindGroup({
				label: `${t.label}-bindings`,
				layout: r.layout,
				entries: [
					{
						binding: 0,
						resource: this.arena.binding(t.a)
					},
					{
						binding: 1,
						resource: u.binding
					},
					{
						binding: 2,
						resource: this.arena.binding(t.output)
					},
					...n === void 0 ? [] : [{
						binding: 3,
						resource: n
					}]
				]
			});
			return new Td(t.label, t.output, r.pipeline, l, a.workgroups, t.rows, t.inner, t.columns, r.specialization.weightLayout, this.executionProfile.kernelBackend, s);
		} catch (i) {
			throw s?.destroy(), i;
		}
	}
	createPreparedPaletteWeight(t, r) {
		if (this.destroyed) throw new Error("Parakeet GEMM kernel was destroyed");
		if (t.preparedPaletteWeight !== void 0) throw new Error(`${t.label} cannot prepare an already prepared weight`);
		Wo(t);
		const a = Go(this.specializedPipelines, t);
		qo(t, a.specialization);
		const n = Ae(t.b.runtimeRecord.layout);
		if (n === void 0) throw new Error(`${t.label} is not a palette-compressed weight`);
		const o = this.createPaletteWeight(t, a.specialization, n, r);
		return {
			source: t.b,
			palette: t.bPalette,
			paletteGroupColumns: t.paletteGroupColumns,
			inner: t.inner,
			columns: t.columns,
			runtimeLayout: a.specialization.weightLayout,
			binding: o.binding,
			preparation: o.preparation
		};
	}
	createInlinePaletteWeight(t, r, a) {
		return a === void 0 ? { binding: t.b.binding } : this.createPaletteWeight(t, r, a, 0);
	}
	createPaletteWeight(t, r, a, n) {
		const o = t.inner * t.columns * Uint16Array.BYTES_PER_ELEMENT;
		if (!Number.isSafeInteger(n) || n < 0 || n % this.device.limits.minStorageBufferOffsetAlignment !== 0 || n + o > 8650752) throw new RangeError(`${t.label} has an invalid transient palette scratch slice`);
		const s = {
			buffer: this.dequantizedWeightScratch,
			offset: n,
			size: o
		}, i = t.bPalette, u = {
			label: `${t.label}-palette-expand`,
			source: t.b.binding,
			palette: i.binding,
			target: s,
			scalarCount: t.inner * t.columns,
			columns: t.columns,
			paletteBits: a,
			paletteGroupColumns: t.paletteGroupColumns,
			paletteGroups: i.runtimeRecord.storageShape[0],
			runtimeLayout: r.weightLayout
		}, l = this.paletteExpander.createPooledDispatch(u, this.paletteParameterPool.bindingFor(u));
		return this.transientPaletteDispatchCountValue += 1, this.transientPaletteExpandedBytesValue += o, {
			binding: s,
			preparation: l
		};
	}
	requirePreparedPaletteWeight(t, r, a) {
		if (a.source !== t.b || a.palette !== t.bPalette || a.paletteGroupColumns !== t.paletteGroupColumns || a.inner !== t.inner || a.columns !== t.columns || a.runtimeLayout !== r.weightLayout) throw new Error(`${t.label} has a mismatched prepared palette weight`);
		return { binding: a.binding };
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.paletteParameterPool.destroy(), this.dequantizedWeightScratch.destroy());
	}
};
function Pn(e, t, r) {
	if (e === "n256-k32-tile-major-f16") return Ei;
	if (e === "n128-k32-tile-major-f32") return t === 1024 && (r === 2048 || r === 3072) ? Pi : ki;
	if (e === "k-by-output-row-major-f32") return $i;
	if (e === "k-by-output-row-major-f16") return vi;
	throw new Error(`Unsupported portable GEMM weight layout ${e}`);
}
function ar(e, t, r, a) {
	const n = Pn(a, t, r);
	if (!Number.isSafeInteger(e) || e <= 0 || !Number.isSafeInteger(t) || t <= 0 || t % n.tileInner !== 0 || !Number.isSafeInteger(r) || r <= 0 || r % Z !== 0) throw new RangeError(`Portable GEMM requires K divisible by ${n.tileInner} and N divisible by 4`);
	return { workgroups: [
		Math.ceil(r / n.tileColumns),
		Math.ceil(e / n.tileRows),
		1
	] };
}
function $n(e, t, r, a) {
	if (!Number.isSafeInteger(e) || e <= 0 || !Number.isSafeInteger(t) || t <= 0 || t % 32 !== 0 || !Number.isSafeInteger(r) || r <= 0 || r % 8 !== 0) throw new RangeError("Subgroup GEMM requires K divisible by 32 and N divisible by 8");
	const n = Ti(a);
	return { workgroups: [
		Math.ceil(r / 256),
		Math.ceil(e / n.tileRows),
		1
	] };
}
function Wo(e) {
	if (!Number.isSafeInteger(e.rows) || e.rows <= 0 || !Number.isSafeInteger(e.inner) || e.inner <= 0 || e.inner % 32 !== 0 || !Number.isSafeInteger(e.columns) || e.columns <= 0 || e.columns % 8 !== 0) throw new RangeError(`Unsupported GEMM shape for ${e.label}`);
	const t = e.inner * e.columns, r = e.b.sourceRecord, a = Ae(r.layout);
	if (r.logicalShape.join(",") !== `${e.inner},${e.columns}`) throw new Error(`${e.label} weight package does not match K=${e.inner}, N=${e.columns}`);
	if (a === void 0 || r.dtype !== "uint32") throw new Error(`${e.label} has an unsupported weight format`);
	const n = a === 5 ? 32 : 16, o = a === 5 ? 5 : 3;
	if (t % n !== 0) throw new Error(`${e.label} palette codes are not group aligned`);
	const s = t / n;
	if (r.byteLength !== s * o * 4 || r.storageShape.join(",") !== `${s},${o}`) throw new Error(`${e.label} has invalid packed palette indices`);
}
function Ci(e) {
	return [
		e.rows,
		e.inner,
		e.columns,
		e.activation,
		e.hasBias ? "bias" : "no-bias",
		e.residualScale === null ? "no-residual" : `residual-${e.residualScale}`
	].join(":");
}
function Go(e, t) {
	if (t.residual === void 0 && t.residualScale !== void 0) throw new Error(`${t.label} supplies a residual scale without a residual`);
	const r = {
		rows: t.rows,
		inner: t.inner,
		columns: t.columns,
		activation: t.activation ?? "none",
		hasBias: t.bias !== void 0,
		residualScale: t.residual === void 0 ? null : t.residualScale ?? 1
	}, a = e.get(Ci(r));
	if (a === void 0) throw new Error(`${t.label} is not a fixed production GEMM signature: M=${r.rows}, K=${r.inner}, N=${r.columns}, activation=${r.activation}, bias=${r.hasBias}, residualScale=${r.residualScale ?? "none"}`);
	return a;
}
function qo(e, t) {
	const r = e.b.runtimeRecord, a = Ae(r.layout);
	if (a !== void 0) {
		const o = e.b.sourceRecord, s = Ae(o.layout), i = e.bPalette, u = e.paletteGroupColumns, l = a === void 0 ? 0 : 1 << a, c = i?.runtimeRecord.storageShape[0];
		if (s !== a || r.dtype !== "uint32" || r.layout !== o.layout || r.logicalShape.join(",") !== `${e.inner},${e.columns}` || r.storageShape.join(",") !== o.storageShape.join(",") || r.byteLength !== o.byteLength || i === void 0 || i.sourceRecord.dtype !== "float16" || i.sourceRecord.layout !== "output-group-by-palette-lut" || i.runtimeRecord.dtype !== "float16" || i.runtimeRecord.layout !== "output-group-by-palette-lut" || i.runtimeRecord.logicalShape.join(",") !== i.sourceRecord.logicalShape.join(",") || i.runtimeRecord.storageShape.join(",") !== `${c},${l}` || i.runtimeRecord.byteLength !== c * l * Uint16Array.BYTES_PER_ELEMENT || !Number.isSafeInteger(u) || u <= 0 || u * c !== e.columns) throw new Error(`${e.label} has invalid transient palette weights`);
		if (e.inner * e.columns * Uint16Array.BYTES_PER_ELEMENT > 8650752) throw new Error(`${e.label} exceeds transient palette scratch`);
		t.weightLayout === "n256-k32-tile-major-f16" && Rl(e.inner, e.columns);
		return;
	}
	const n = [e.inner, e.columns];
	if (r.dtype !== "float16" || r.layout !== t.weightLayout || r.logicalShape.join(",") !== `${e.inner},${e.columns}` || r.storageShape.join(",") !== n.join(",") || r.byteLength !== e.inner * e.columns * Uint16Array.BYTES_PER_ELEMENT || e.bPalette !== void 0 || e.paletteGroupColumns !== void 0) throw new Error(`${e.label} has invalid ${t.weightLayout} weights`);
}
async function Ld(e, t, r) {
	if (t === "portable" != (r !== null)) throw new Error("Portable FP16 GEMM load encoding does not match its kernel backend");
	const a = await Promise.all(Uo.map(async (o) => {
		const s = xd(o), i = t === "portable" ? "-portable" : "", u = e.createBindGroupLayout({
			label: `parakeet-gemm-${o.label}${i}-bindings`,
			entries: [
				Ye(0, !1, s?.a),
				Ye(1, !0, s?.b),
				Ye(2, !1, s?.c),
				...o.hasBias ? [Ye(3, !0, s?.optional)] : o.residualScale === null ? [] : [Ye(3, !1, s?.optional)]
			]
		}), l = e.createPipelineLayout({ bindGroupLayouts: [u] }), c = {
			specialization: o,
			pipeline: t === "subgroups" ? await Md(e, l, o) : await Id(e, l, o, r),
			layout: u
		};
		return [Ci(o), c];
	})), n = new Map(a);
	if (n.size !== Uo.length) throw new Error("Duplicate fixed production GEMM specialization");
	return n;
}
async function Md(e, t, r) {
	const a = `parakeet-gemm-${r.label}`, n = e.createShaderModule({
		label: a,
		code: Od(r)
	}), o = (await n.getCompilationInfo()).messages.filter((s) => s.type === "error");
	if (o.length > 0) throw new Error(`${a} WGSL failed: ` + o.map((s) => `${s.lineNum}:${s.linePos} ${s.message}`).join("; "));
	return e.createComputePipelineAsync({
		label: a,
		layout: t,
		compute: {
			module: n,
			entryPoint: "main"
		}
	});
}
async function Cd(e) {
	return (await e.createShaderModule({
		label: "parakeet-fp16-portable-bitcast-load-probe",
		code: Bd
	}).getCompilationInfo()).messages.some((t) => t.type === "error") ? nn : Rd;
}
async function Id(e, t, r, a) {
	const n = `parakeet-gemm-${r.label}-portable`, o = e.createShaderModule({
		label: n,
		code: Nd(r, a)
	}), s = (await o.getCompilationInfo()).messages.filter((i) => i.type === "error");
	if (s.length > 0) throw new Error(`${n} WGSL failed: ` + s.map((i) => `${i.lineNum}:${i.linePos} ${i.message}`).join("; "));
	return e.createComputePipelineAsync({
		label: n,
		layout: t,
		compute: {
			module: o,
			entryPoint: "main"
		}
	});
}
function xd(e) {
	if (e.weightLayout !== "n256-k32-tile-major-f16") return;
	const t = Uint16Array.BYTES_PER_ELEMENT, r = e.rows * e.inner * t, a = e.inner * e.columns * t, n = e.rows * e.columns * t;
	return {
		a: r,
		b: a,
		c: n,
		optional: e.hasBias ? e.columns * Float32Array.BYTES_PER_ELEMENT : e.residualScale === null ? void 0 : n
	};
}
function Od(e) {
	if ($n(e.rows, e.inner, e.columns, e.weightLayout), e.hasBias && e.residualScale !== null) throw new Error(`${e.label} cannot fuse bias and residual together`);
	const t = e.weightLayout === at;
	if (t && e.inner !== 1024 && e.inner !== 4096) throw new Error(`${e.label} direct-B FP16 GEMM requires K1024 or K4096`);
	const r = t && e.inner === 4096, a = r ? Z * 2 : Z, n = e.inner / a, o = e.columns / 8, s = e.columns / Z, i = e.columns % 256 !== 0, u = Ti(e.weightLayout);
	if (t && (e.inner % 32 !== 0 || e.columns % 256 !== 0)) throw new Error(`${e.label} cannot use direct K32/N256 tile-major weights`);
	const l = e.inner / 32, c = (q) => t ? `, ${q}` : "", d = c(e.rows * n), h = c(e.inner * o), f = c(e.rows * s), p = t ? `
  if (
    group.x >= ${e.columns / 256}u ||
    group.y >= ${e.rows / u.tileRows}u ||
    group.z != 0u ||
    subgroup >= ${u.subgroupCount}u
  ) {
    return;
  }` : "", _ = t ? `if (subgroup_lane < ${u.rowsPerSubgroup}u)` : `if (
        subgroup_lane < ${u.rowsPerSubgroup}u &&
        a_row < ROWS
      )`, b = Array.from({ length: u.rowsPerSubgroup }, (q, U) => Array.from({ length: Qr }, (we, X) => `  var acc${U}_${X} = vec4<f16>(0.0h);`).join(`
`)).join(`
`), w = Array.from({ length: u.rowsPerSubgroup }, (q, U) => `      let a${U} = bitcast<vec4<f16>>(
        subgroupBroadcast(packed_a, ${U}u)
      );`).join(`
`), g = (q) => {
		const U = Array.from({ length: u.rowsPerSubgroup }, (we, X) => Array.from({ length: Qr }, (Be, ae) => {
			const ye = t ? `a${X}_${q}` : `a${X}[${q}]`;
			return (t && ae === 0 ? `      let a${X}_${q} = subgroupBroadcast(local_a[${q}], ${X}u);
` : "") + `      acc${X}_${ae} = fma(vec4<f16>(${ye}), b${ae}, acc${X}_${ae});`;
		}).join(`
`)).join(`
`);
		return `
    {
      let packed_b = ${t ? `matrix_b[
        direct_b_tile_base +
          (k_vector * ${Z}u + ${q}u)
            * ${Kt}u + subgroup_lane
      ]` : `tile_b[
        (k_vector * ${Z}u + ${q}u)
          * ${Kt}u + subgroup_lane
      ]`};
      let b0 = bitcast<vec4<f16>>(packed_b.xy);
      let b1 = bitcast<vec4<f16>>(packed_b.zw);
${U}
    }`;
	}, y = t ? "" : w, B = Array.from({ length: Z }, (q, U) => g(U)).join(`
`), k = r ? `
    {
      let k_vector = a_vector * 2u;
      let local_a = bitcast<vec4<f16>>(packed_a.xy);
${B}
    }
    {
      let k_vector = a_vector * 2u + 1u;
      let local_a = bitcast<vec4<f16>>(packed_a.zw);
${B}
    }` : "", O = Array.from({ length: u.rowsPerSubgroup }, (q, U) => Array.from({ length: Qr }, (we, X) => t ? `
  {
    let row = row_base + ${U}u;
    let column_vector = column_vector_base + ${X}u;
    let output_base = column_vector * ${Z}u;
    var value = vec4<f32>(acc${U}_${X});
${on(e)}
${Ir(e.activation)}
    let output_index =
      row * COLUMN_VECTORS + column_vector;
${sn(e)}
    matrix_c[output_index] = vec4<f16>(value);
  }` : `
  {
    let row = row_base + ${U}u;
    let column_vector = column_vector_base + ${X}u;
    if (${i ? "row < ROWS && column_vector < COLUMN_VECTORS" : "row < ROWS"}) {
      let output_base = column_vector * ${Z}u;
      var value = vec4<f32>(acc${U}_${X});
${on(e)}
${Ir(e.activation)}
      let output_index =
        row * COLUMN_VECTORS + column_vector;
${sn(e)}
      matrix_c[output_index] = vec4<f16>(value);
    }
  }`).join(`
`)).join(`
`), A = e.hasBias ? `
@group(0) @binding(3) var<storage, read> bias: array<f32>;` : e.residualScale === null ? "" : `
@group(0) @binding(3) var<storage, read_write>
  residual: array<vec4<f16>${f}>;`, P = i ? `    if (b_pack < WEIGHT_PACKS_PER_ROW) {
      tile_b[item] = matrix_b[
        (k_base + b_k) * WEIGHT_PACKS_PER_ROW + b_pack
      ];
    } else {
      tile_b[item] = vec4<u32>(0u);
    }` : `    tile_b[item] = matrix_b[
      (k_base + b_k) * WEIGHT_PACKS_PER_ROW + b_pack
    ];`, F = t ? "" : `var<workgroup> tile_b:
  array<vec4<u32>, ${Sr}>;
`, pe = t ? "" : Fd(P, u.workgroupSize), H = t ? "" : `  @builtin(local_invocation_index) local_index: u32,
`, G = t ? `    let direct_b_tile_base =
      (group.x * ${l}u +
        k_base / 32u) *
      ${Sr}u;` : `    load_b_tile(k_base, local_index, group.x);
    workgroupBarrier();`, v = t ? "" : "    workgroupBarrier();", V = r ? `
    for (
      var a_vector = 0u;
      a_vector < ${32 / (Z * 2)}u;
      a_vector += 1u
    ) {
      var packed_a = vec4<u32>(0u);
      let a_row = row_base + subgroup_lane;
      ${_} {
        packed_a = matrix_a[
          a_row * A_VECTORS_PER_ROW
            + k_base / ${Z * 2}u
            + a_vector
        ];
      }
${k}
    }` : `
    for (
      var k_vector = 0u;
      k_vector < ${32 / Z}u;
      k_vector += 1u
    ) {
      var packed_a = vec2<u32>(0u);
      let a_row = row_base + subgroup_lane;
      ${_} {
        packed_a = matrix_a[
          a_row * A_VECTORS_PER_ROW
            + k_base / ${Z}u
            + k_vector
        ];
      }
${y}
${B}
    }`, ce = t && e.inner === 1024 ? `
  let direct_b_tile_base =
    group.x * ${l * Sr}u;
  for (
    var k_vector = 0u;
    k_vector < A_VECTORS_PER_ROW;
    k_vector += 1u
  ) {
    var packed_a = vec2<u32>(0u);
    let a_row = row_base + subgroup_lane;
    ${_} {
      packed_a = matrix_a[
        a_row * A_VECTORS_PER_ROW + k_vector
      ];
    }
    let local_a = bitcast<vec4<f16>>(packed_a);
${B}
  }` : `
  for (
    var k_base = 0u;
    k_base < INNER;
    k_base += 32u
  ) {
${G}
${V}
${v}
  }`, _e = r ? "vec4<u32>" : "vec2<u32>";
	return `
enable f16;
enable subgroups;

const ROWS = ${e.rows}u;
const INNER = ${e.inner}u;
const A_VECTORS_PER_ROW = ${n}u;
const WEIGHT_PACKS_PER_ROW = ${o}u;
const COLUMN_VECTORS = ${s}u;

@group(0) @binding(0) var<storage, read_write>
  matrix_a: array<${_e}${d}>;
@group(0) @binding(1) var<storage, read>
  matrix_b: array<vec4<u32>${h}>;
@group(0) @binding(2) var<storage, read_write>
  matrix_c: array<vec4<f16>${f}>;
${A}

${F}

${pe}

@compute @workgroup_size(${u.workgroupSize}, 1, 1)
fn main(
${H}  @builtin(subgroup_invocation_id) subgroup_lane: u32,
  @builtin(subgroup_id) subgroup: u32,
  @builtin(subgroup_size) subgroup_size: u32,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  if (subgroup_size != ${rr}u) {
    return;
  }${p}
  let row_base =
    group.y * ${u.tileRows}u
      + subgroup * ${u.rowsPerSubgroup}u;
  let column_vector_base =
    group.x * ${yi}u
      + subgroup_lane * ${Qr}u;
${b}
${ce}

${O}
}
`;
}
function Fd(e, t) {
	return `fn load_b_tile(
  k_base: u32,
  local_index: u32,
  group_x: u32,
) {
  for (
    var item = local_index;
    item < ${Sr}u;
    item += ${t}u
  ) {
    let b_k = item / ${Kt}u;
    let b_pack =
      group_x * ${Kt}u
        + item % ${Kt}u;
${e}
  }
}`;
}
function Nd(e, t = nn) {
	if (ar(e.rows, e.inner, e.columns, e.weightLayout), e.hasBias && e.residualScale !== null) throw new Error(`${e.label} cannot fuse bias and residual together`);
	const r = e.weightLayout === at, a = t === nn, n = a ? "vec4<f16>" : "vec2<u32>", o = a ? "vec4<f16>(0.0h)" : "vec2<u32>(0u)", s = (G) => a ? G : `unpack_f16x4(${G})`, i = Pn(e.weightLayout, e.inner, e.columns), u = i.tileColumns / Z, l = i.workgroupSize / u, c = i.tileRows / l, d = i.tileInner / Z, h = i.tileRows * d, f = i.tileInner * u, p = e.inner / Z, _ = e.columns / Z, b = e.inner / 32, w = 256 / Z, g = 256 / i.tileColumns, y = Array.from({ length: c }, (G, v) => `  var acc${v} = vec4<f16>(0.0h);`).join(`
`), B = Array.from({ length: c }, (G, v) => {
		const V = `tile_a[(local_row_base + ${v}u) * ${d}u + k_vector]`;
		return `    let a${v} = ${s(V)};`;
	}).join(`
`), k = Array.from({ length: Z }, (G, v) => {
		const V = r ? `matrix_b[
        direct_b_tile_base +
          (k_vector * ${Z}u + ${v}u) *
            ${w}u +
          direct_b_slice * ${u}u +
          local_column_vector
      ]` : `tile_b[
        (k_vector * ${Z}u + ${v}u) *
          ${u}u +
          local_column_vector
      ]`, ce = Array.from({ length: c }, (_e, q) => `      acc${q} = fma(vec4<f16>(f16(a${q}[${v}])), b, acc${q});`).join(`
`);
		return `
    {
      let b = ${s(V)};
${ce}
    }`;
	}).join(`
`), O = Array.from({ length: c }, (G, v) => `
  {
    let row = row_base + local_row_base + ${v}u;
    if (row < ROWS && column_vector < COLUMN_VECTORS) {
      let output_base = column_vector * ${Z}u;
      var value = vec4<f32>(acc${v});
${on(e)}
${Ir(e.activation)}
      let output_index = row * COLUMN_VECTORS + column_vector;
${sn(e)}
      matrix_c[output_index] = vec4<f16>(value);
    }
  }`).join(`
`), A = e.hasBias ? `
@group(0) @binding(3) var<storage, read> bias: array<f32>;` : e.residualScale === null ? "" : `
@group(0) @binding(3) var<storage, read_write>
  residual: array<vec4<f16>>;`, P = r ? "" : `var<workgroup> tile_b:
  array<${n}, ${f}>;`, F = r ? "" : `
    for (
      var item = lane;
      item < ${f}u;
      item += ${i.workgroupSize}u
    ) {
      let k_scalar = item / ${u}u;
      let local_column = item % ${u}u;
      let source_column =
        group.x * ${u}u + local_column;
      if (source_column < COLUMN_VECTORS) {
        tile_b[item] = matrix_b[
          (k_base + k_scalar) * COLUMN_VECTORS + source_column
        ];
      } else {
        tile_b[item] = ${o};
      }
    }`, pe = r ? `
    let direct_b_tile =
      group.x / ${g}u;
    let direct_b_slice =
      group.x % ${g}u;
    let direct_b_tile_base =
      (direct_b_tile * ${b}u +
        k_base / 32u) *
        ${32 * w}u +
      (k_base % 32u) *
        ${w}u;` : "", H = a ? "" : t === "bitcast-vec2-u32-to-vec4-f16" ? `fn unpack_f16x4(
  packed: vec2<u32>,
) -> vec4<f16> {
  return bitcast<vec4<f16>>(packed);
}` : `fn unpack_f16x4(
  packed: vec2<u32>,
) -> vec4<f16> {
  let xy = unpack2x16float(packed.x);
  let zw = unpack2x16float(packed.y);
  return vec4<f16>(
    f16(xy.x),
    f16(xy.y),
    f16(zw.x),
    f16(zw.y)
  );
}`;
	return `
enable f16;

const ROWS = ${e.rows}u;
const INNER = ${e.inner}u;
const A_VECTORS_PER_ROW = ${p}u;
const COLUMN_VECTORS = ${_}u;

@group(0) @binding(0) var<storage, read_write>
  matrix_a: array<${n}>;
@group(0) @binding(1) var<storage, read>
  matrix_b: array<${n}>;
@group(0) @binding(2) var<storage, read_write>
  matrix_c: array<vec4<f16>>;
${A}

var<workgroup> tile_a:
  array<${n}, ${h}>;
${P}

${H}

@compute @workgroup_size(${i.workgroupSize}, 1, 1)
fn main(
  @builtin(local_invocation_index) lane: u32,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let local_column_vector =
    lane % ${u}u;
  let local_row_group =
    lane / ${u}u;
  let local_row_base =
    local_row_group * ${c}u;
  let row_base = group.y * ${i.tileRows}u;
  let column_vector =
    group.x * ${u}u +
      local_column_vector;
${y}

  for (
    var k_base = 0u;
    k_base < INNER;
    k_base += ${i.tileInner}u
  ) {
    for (
      var item = lane;
      item < ${h}u;
      item += ${i.workgroupSize}u
    ) {
      let tile_row = item / ${d}u;
      let k_vector = item % ${d}u;
      let source_row = row_base + tile_row;
      if (source_row < ROWS) {
        tile_a[item] = matrix_a[
          source_row * A_VECTORS_PER_ROW +
            k_base / ${Z}u + k_vector
        ];
      } else {
        tile_a[item] = ${o};
      }
    }
${F}
${pe}
    workgroupBarrier();

    for (
      var k_vector = 0u;
      k_vector < ${d}u;
      k_vector += 1u
    ) {
${B}
${k}
    }
    if (k_base + ${i.tileInner}u < INNER) {
      workgroupBarrier();
    }
  }
${O}
}
`;
}
function on(e) {
	return e.hasBias ? `      value += vec4<f32>(
        bias[output_base + 0u],
        bias[output_base + 1u],
        bias[output_base + 2u],
        bias[output_base + 3u]
      );` : "";
}
function Ir(e) {
	switch (e) {
		case "none": return "";
		case "silu": return `      let bounded = clamp(
        value,
        vec4<f32>(-20.0),
        vec4<f32>(20.0)
      );
      value = value / (vec4<f32>(1.0) + exp(-bounded));`;
		case "relu": return "      value = max(value, vec4<f32>(0.0));";
	}
}
function sn(e) {
	const t = e.residualScale;
	return t === null ? "" : `      value = vec4<f32>(residual[output_index])
        + ${t === 1 ? "1.0" : String(t)} * value;`;
}
function Ye(e, t, r) {
	return {
		binding: e,
		visibility: GPUShaderStage.COMPUTE,
		buffer: {
			type: t ? "read-only-storage" : "storage",
			...r === void 0 ? {} : { minBindingSize: r }
		}
	};
}
const Ii = 17301504, Q = 4, xi = 128 / Q, Ud = xi / rr, Yt = 128 / Q, Er = 32 * Yt, Wd = Er * Q * Float32Array.BYTES_PER_ELEMENT, Oi = Ni(32, 128), Fi = Ni(48, 192);
function Ni(e, t) {
	const r = t / rr, a = e / r;
	if (!Number.isSafeInteger(r) || r <= 0 || !Number.isSafeInteger(a) || a !== 8) throw new Error(`Invalid FP32 scalar GEMM geometry M${e}/WG${t}`);
	return {
		tileRows: e,
		workgroupSize: t,
		subgroupCount: r,
		rowsPerSubgroup: a
	};
}
function Ui(e) {
	if (e === "n128-k32-tile-major-f32") return Oi;
	if (e === "k-by-output-row-major-f32") return Fi;
	throw new Error(`Unsupported FP32 scalar GEMM weight layout ${e}`);
}
const Do = [
	{
		label: "encoder-layer-ff-expand",
		rows: 7520,
		inner: 1024,
		columns: 4096,
		activation: "silu",
		hasBias: !1,
		residualScale: null,
		weightLayout: nt
	},
	{
		label: "encoder-layer-ff-contract",
		rows: 7520,
		inner: 4096,
		columns: 1024,
		activation: "none",
		hasBias: !1,
		residualScale: .5,
		weightLayout: nt
	},
	{
		label: "encoder-layer-attention-qkv",
		rows: 7520,
		inner: 1024,
		columns: 3072,
		activation: "none",
		hasBias: !1,
		residualScale: null,
		weightLayout: nt
	},
	{
		label: "encoder-layer-residual-1024",
		rows: 7520,
		inner: 1024,
		columns: 1024,
		activation: "none",
		hasBias: !1,
		residualScale: 1,
		weightLayout: nt
	},
	{
		label: "encoder-layer-convolution-expand",
		rows: 7520,
		inner: 1024,
		columns: 2048,
		activation: "none",
		hasBias: !1,
		residualScale: null,
		weightLayout: nt
	},
	{
		label: "encoder-projector",
		rows: 7520,
		inner: 1024,
		columns: 640,
		activation: "none",
		hasBias: !0,
		residualScale: null,
		weightLayout: ze
	},
	{
		label: "subsampling-pointwise3",
		rows: 12032,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: ze
	},
	{
		label: "subsampling-pointwise3-b2",
		rows: 24064,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: ze
	},
	{
		label: "subsampling-pointwise3-b3",
		rows: 36096,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: ze
	},
	{
		label: "subsampling-pointwise6",
		rows: 3008,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: ze
	},
	{
		label: "subsampling-pointwise6-b2",
		rows: 6016,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: ze
	},
	{
		label: "subsampling-pointwise6-b3",
		rows: 9024,
		inner: 256,
		columns: 256,
		activation: "relu",
		hasBias: !0,
		residualScale: null,
		weightLayout: ze
	},
	{
		label: "subsampling-flatten-project",
		rows: 188,
		inner: 4096,
		columns: 1024,
		activation: "none",
		hasBias: !0,
		residualScale: null,
		weightLayout: ze
	},
	{
		label: "subsampling-flatten-project-b2",
		rows: 376,
		inner: 4096,
		columns: 1024,
		activation: "none",
		hasBias: !0,
		residualScale: null,
		weightLayout: ze
	},
	{
		label: "subsampling-flatten-project-b3",
		rows: 564,
		inner: 4096,
		columns: 1024,
		activation: "none",
		hasBias: !0,
		residualScale: null,
		weightLayout: ze
	}
];
function Rn(e, t, r, a) {
	if (!Number.isSafeInteger(e) || e <= 0 || !Number.isSafeInteger(t) || t <= 0 || t % 32 !== 0 || !Number.isSafeInteger(r) || r <= 0 || r % Q !== 0) throw new RangeError("FP32 subgroup GEMM requires K divisible by 32 and N divisible by 4");
	const n = Ui(a);
	return { workgroups: [
		Math.ceil(r / 128),
		Math.ceil(e / n.tileRows),
		1
	] };
}
function Gd(e) {
	if (Rn(e.rows, e.inner, e.columns, e.weightLayout), e.hasBias && e.residualScale !== null) throw new Error(`${e.label} cannot fuse bias and residual together`);
	const t = e.inner / Q, r = e.columns / Q, a = e.columns / Q, n = e.columns % 128 !== 0, o = e.weightLayout === nt, s = Ui(e.weightLayout);
	if (o && (e.inner % 32 !== 0 || e.columns % 128 !== 0)) throw new Error(`${e.label} cannot use direct K32/N128 tile-major weights`);
	const i = e.inner / 32, u = Array.from({ length: s.rowsPerSubgroup }, (B, k) => `  var acc${k} = vec4<f32>(0.0);`).join(`
`), l = Array.from({ length: s.rowsPerSubgroup }, (B, k) => `      let a${k} = subgroupBroadcast(packed_a, ${k}u);`).join(`
`), c = Array.from({ length: Q }, (B, k) => {
		const O = Array.from({ length: s.rowsPerSubgroup }, (A, P) => o ? `      let a${P}_${k} = subgroupBroadcast(packed_a[${k}], ${P}u);
      acc${P} = fma(vec4<f32>(a${P}_${k}), b, acc${P});` : `      acc${P} = fma(vec4<f32>(a${P}[${k}]), b, acc${P});`).join(`
`);
		return `
    {
      let b = ${o ? `matrix_b[
        direct_b_tile_base +
          (k_vector * ${Q}u + ${k}u)
            * ${Yt}u + subgroup_lane
      ]` : `tile_b[
        (k_vector * ${Q}u + ${k}u)
          * ${Yt}u + subgroup_lane
      ]`};
${O}
    }`;
	}).join(`
`), d = Array.from({ length: s.rowsPerSubgroup }, (B, k) => `
  {
    let row = row_base + ${k}u;
    let column_vector = column_vector_base;
    if (${n ? "row < ROWS && column_vector < COLUMN_VECTORS" : "row < ROWS"}) {
      let output_base = column_vector * ${Q}u;
      var value = acc${k};
${Wi(e)}
${Ir(e.activation)}
      let output_index =
        row * COLUMN_VECTORS + column_vector;
${Gi(e)}
      matrix_c[output_index] = value;
    }
  }`).join(`
`), h = e.hasBias ? `
@group(0) @binding(3) var<storage, read> bias: array<f32>;` : e.residualScale === null ? "" : `
@group(0) @binding(3) var<storage, read_write>
  residual: array<vec4<f32>>;`, f = n ? `    if (b_vector < WEIGHT_VECTORS_PER_ROW) {
      tile_b[item] = matrix_b[
        (k_base + b_k) * WEIGHT_VECTORS_PER_ROW + b_vector
      ];
    } else {
      tile_b[item] = vec4<f32>(0.0);
    }` : `    tile_b[item] = matrix_b[
      (k_base + b_k) * WEIGHT_VECTORS_PER_ROW + b_vector
    ];`, p = o ? "" : `var<workgroup> tile_b:
  array<vec4<f32>, ${Er}>;
`, _ = o ? "" : qd(f, s.workgroupSize), b = o ? "" : `  @builtin(local_invocation_index) local_index: u32,
`, w = o ? `    let direct_b_tile_base =
      (group.x * ${i}u +
        k_base / 32u) *
      ${Er}u;` : `    load_b_tile(k_base, local_index, group.x);
    workgroupBarrier();`, g = o ? "" : "    workgroupBarrier();", y = o && e.inner === 1024 ? `
  let direct_b_tile_base =
    group.x * ${i * Er}u;
  for (
    var k_vector = 0u;
    k_vector < A_VECTORS_PER_ROW;
    k_vector += 1u
  ) {
    var packed_a = vec4<f32>(0.0);
    let a_row = row_base + subgroup_lane;
    if (
      subgroup_lane < ${s.rowsPerSubgroup}u &&
      a_row < ROWS
    ) {
      packed_a = matrix_a[
        a_row * A_VECTORS_PER_ROW + k_vector
      ];
    }
${c}
  }` : `
  for (
    var k_base = 0u;
    k_base < INNER;
    k_base += 32u
  ) {
${w}

    for (
      var k_vector = 0u;
      k_vector < ${32 / Q}u;
      k_vector += 1u
    ) {
      var packed_a = vec4<f32>(0.0);
      let a_row = row_base + subgroup_lane;
      if (
        subgroup_lane < ${s.rowsPerSubgroup}u &&
        a_row < ROWS
      ) {
        packed_a = matrix_a[
          a_row * A_VECTORS_PER_ROW
            + k_base / ${Q}u
            + k_vector
        ];
      }
${o ? "" : l}
${c}
    }
${g}
  }`;
	return `
enable subgroups;

const ROWS = ${e.rows}u;
const INNER = ${e.inner}u;
const A_VECTORS_PER_ROW = ${t}u;
const WEIGHT_VECTORS_PER_ROW = ${r}u;
const COLUMN_VECTORS = ${a}u;

@group(0) @binding(0) var<storage, read_write>
  matrix_a: array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>
  matrix_b: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read_write>
  matrix_c: array<vec4<f32>>;
${h}

${p}

${_}

@compute @workgroup_size(${s.workgroupSize}, 1, 1)
fn main(
${b}  @builtin(subgroup_invocation_id) subgroup_lane: u32,
  @builtin(subgroup_id) subgroup: u32,
  @builtin(subgroup_size) subgroup_size: u32,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  if (subgroup_size != ${rr}u) {
    return;
  }
  let row_base =
    group.y * ${s.tileRows}u
      + subgroup * ${s.rowsPerSubgroup}u;
  let column_vector_base =
    group.x * ${xi}u
      + subgroup_lane * ${Ud}u;
${u}

${y}

${d}
}
`;
}
function qd(e, t) {
	return `fn load_b_tile(
  k_base: u32,
  local_index: u32,
  group_x: u32,
) {
  for (
    var item = local_index;
    item < ${Er}u;
    item += ${t}u
  ) {
    let b_k = item / ${Yt}u;
    let b_vector =
      group_x * ${Yt}u
        + item % ${Yt}u;
${e}
  }
}`;
}
function Dd(e) {
	if (ar(e.rows, e.inner, e.columns, e.weightLayout), e.hasBias && e.residualScale !== null) throw new Error(`${e.label} cannot fuse bias and residual together`);
	const t = e.weightLayout === nt, r = Pn(e.weightLayout, e.inner, e.columns), a = r.tileColumns / Q, n = r.workgroupSize / a, o = r.tileRows / n, s = r.tileInner / Q, i = r.tileRows * s, u = r.tileInner * a, l = e.inner / Q, c = e.columns / Q, d = e.inner / 32, h = 128 / Q, f = 128 / r.tileColumns, p = Array.from({ length: o }, (O, A) => `  var acc${A} = vec4<f32>(0.0);`).join(`
`), _ = Array.from({ length: o }, (O, A) => `    let a${A} = tile_a[(local_row_base + ${A}u) * ${s}u + k_vector];`).join(`
`), b = Array.from({ length: Q }, (O, A) => `
    {
      let b = ${t ? `matrix_b[
        direct_b_tile_base +
          (k_vector * ${Q}u + ${A}u) *
            ${h}u +
          direct_b_slice * ${a}u +
          local_column_vector
      ]` : `tile_b[
        (k_vector * ${Q}u + ${A}u) *
          ${a}u +
          local_column_vector
      ]`};
${Array.from({ length: o }, (P, F) => `      acc${F} = fma(vec4<f32>(a${F}[${A}]), b, acc${F});`).join(`
`)}
    }`).join(`
`), w = Array.from({ length: o }, (O, A) => `
  {
    let row = row_base + local_row_base + ${A}u;
    if (row < ROWS && column_vector < COLUMN_VECTORS) {
      let output_base = column_vector * ${Q}u;
      var value = acc${A};
${Wi(e)}
${Ir(e.activation)}
      let output_index = row * COLUMN_VECTORS + column_vector;
${Gi(e)}
      matrix_c[output_index] = value;
    }
  }`).join(`
`), g = e.hasBias ? `
@group(0) @binding(3) var<storage, read> bias: array<f32>;` : e.residualScale === null ? "" : `
@group(0) @binding(3) var<storage, read_write>
  residual: array<vec4<f32>>;`, y = t ? "" : `var<workgroup> tile_b:
  array<vec4<f32>, ${u}>;`, B = t ? "" : `
    for (
      var item = lane;
      item < ${u}u;
      item += ${r.workgroupSize}u
    ) {
      let k_scalar = item / ${a}u;
      let local_column = item % ${a}u;
      let source_column =
        group.x * ${a}u + local_column;
      if (source_column < COLUMN_VECTORS) {
        tile_b[item] = matrix_b[
          (k_base + k_scalar) * COLUMN_VECTORS + source_column
        ];
      } else {
        tile_b[item] = vec4<f32>(0.0);
      }
    }`, k = t ? `
    let direct_b_tile =
      group.x / ${f}u;
    let direct_b_slice =
      group.x % ${f}u;
    let direct_b_tile_base =
      (direct_b_tile * ${d}u +
        k_base / 32u) *
        ${32 * h}u +
      (k_base % 32u) *
        ${h}u;` : "";
	return `
const ROWS = ${e.rows}u;
const INNER = ${e.inner}u;
const A_VECTORS_PER_ROW = ${l}u;
const COLUMN_VECTORS = ${c}u;

@group(0) @binding(0) var<storage, read_write>
  matrix_a: array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>
  matrix_b: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read_write>
  matrix_c: array<vec4<f32>>;
${g}

var<workgroup> tile_a:
  array<vec4<f32>, ${i}>;
${y}

@compute @workgroup_size(${r.workgroupSize}, 1, 1)
fn main(
  @builtin(local_invocation_index) lane: u32,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let local_column_vector =
    lane % ${a}u;
  let local_row_group =
    lane / ${a}u;
  let local_row_base =
    local_row_group * ${o}u;
  let row_base = group.y * ${r.tileRows}u;
  let column_vector =
    group.x * ${a}u +
      local_column_vector;
${p}

  for (
    var k_base = 0u;
    k_base < INNER;
    k_base += ${r.tileInner}u
  ) {
    for (
      var item = lane;
      item < ${i}u;
      item += ${r.workgroupSize}u
    ) {
      let tile_row = item / ${s}u;
      let k_vector = item % ${s}u;
      let source_row = row_base + tile_row;
      if (source_row < ROWS) {
        tile_a[item] = matrix_a[
          source_row * A_VECTORS_PER_ROW +
            k_base / ${Q}u + k_vector
        ];
      } else {
        tile_a[item] = vec4<f32>(0.0);
      }
    }
${B}
${k}
    workgroupBarrier();

    for (
      var k_vector = 0u;
      k_vector < ${s}u;
      k_vector += 1u
    ) {
${_}
${b}
    }
    if (k_base + ${r.tileInner}u < INNER) {
      workgroupBarrier();
    }
  }
${w}
}
`;
}
function Wi(e) {
	return e.hasBias ? `      value += vec4<f32>(
        bias[output_base + 0u],
        bias[output_base + 1u],
        bias[output_base + 2u],
        bias[output_base + 3u]
      );` : "";
}
function Gi(e) {
	const t = e.residualScale;
	return t === null ? "" : `      value = residual[output_index]
        + ${t === 1 ? "1.0" : String(t)} * value;`;
}
var zd = class {
	label;
	output;
	pipeline;
	bindGroup;
	workgroups;
	rows;
	inner;
	columns;
	weightLayout;
	kernelBackend;
	preparation;
	destroyed = !1;
	constructor(e, t, r, a, n, o, s, i, u, l, c) {
		this.label = e, this.output = t, this.pipeline = r, this.bindGroup = a, this.workgroups = n, this.rows = o, this.inner = s, this.columns = i, this.weightLayout = u, this.kernelBackend = l, this.preparation = c;
	}
	encode(e, t, r) {
		if (this.destroyed) throw new Error(`${this.label} was destroyed`);
		this.preparation?.encode(e);
		let a = this.workgroups;
		if (r !== void 0) {
			const o = r.rows;
			if (!Number.isSafeInteger(o) || o <= 0 || o > this.rows) throw new RangeError(`${this.label} active rows must be in [1, ${this.rows}]`);
			a = this.kernelBackend === "subgroups" ? Rn(o, this.inner, this.columns, this.weightLayout).workgroups : ar(o, this.inner, this.columns, this.weightLayout).workgroups;
		}
		const n = e.beginComputePass(t === void 0 ? { label: this.label } : {
			label: this.label,
			timestampWrites: t
		});
		n.setBindGroup(0, this.bindGroup), Li(a) && (n.setPipeline(this.pipeline), n.dispatchWorkgroups(...a)), n.end();
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.preparation?.destroy());
	}
}, zo = class qi {
	device;
	arena;
	specializedPipelines;
	paletteExpander;
	paletteParameterPool;
	dequantizedWeightScratch;
	executionProfile;
	destroyed = !1;
	transientPaletteDispatchCountValue = 0;
	transientPaletteExpandedBytesValue = 0;
	constructor(t, r, a, n, o, s, i) {
		this.device = t, this.arena = r, this.specializedPipelines = a, this.paletteExpander = n, this.paletteParameterPool = o, this.dequantizedWeightScratch = s, this.executionProfile = i;
	}
	get transientPaletteParameterBytes() {
		return this.paletteParameterPool.byteLength;
	}
	get transientPaletteParameterUsedSlots() {
		return this.paletteParameterPool.usedSlots;
	}
	get transientPaletteDispatchCount() {
		return this.transientPaletteDispatchCountValue;
	}
	get transientPaletteExpandedBytes() {
		return this.transientPaletteExpandedBytesValue;
	}
	static async create(t, r, a = ti) {
		if (a.precision !== "fp32") throw new Error("Parakeet FP32 GEMM requires an FP32 execution profile");
		if (a.kernelBackend === "subgroups" && !t.features.has("subgroups")) throw new Error("Parakeet FP32 GEMM requires WebGPU subgroups");
		const n = a.kernelBackend === "subgroups" ? Math.max(Oi.workgroupSize, Fi.workgroupSize) : Math.max(ki.workgroupSize, Pi.workgroupSize, $i.workgroupSize);
		if (t.limits.maxComputeInvocationsPerWorkgroup < n || t.limits.maxComputeWorkgroupSizeX < n) throw new Error(`Parakeet FP32 GEMM requires ${n} workgroup lanes`);
		const o = a.kernelBackend === "subgroups" ? Wd : $d;
		if (t.limits.maxComputeWorkgroupStorageSize < o) throw new Error(`Parakeet FP32 GEMM requires ${o} bytes of workgroup storage`);
		const [s, i] = await Promise.all([jd(t, a.kernelBackend), _i.create(t, a)]), u = t.createBuffer({
			label: "parakeet-fp32-transient-palette-weight-scratch",
			size: Ii,
			usage: GPUBufferUsage.STORAGE
		});
		try {
			const l = new pi(t, 9, "parakeet-fp32-transient-palette-parameter-pool", a);
			return new qi(t, r, s, i, l, u, a);
		} catch (l) {
			throw u.destroy(), l;
		}
	}
	createDispatch(t) {
		if (this.destroyed) throw new Error("Parakeet FP32 GEMM kernel was destroyed");
		jo(t);
		const r = Ho(this.specializedPipelines, t);
		Vo(t, r.specialization);
		const a = this.executionProfile.kernelBackend === "subgroups" ? Rn(t.rows, t.inner, t.columns, r.specialization.weightLayout) : ar(t.rows, t.inner, t.columns, r.specialization.weightLayout), n = t.bias?.binding ?? (t.residual === void 0 ? void 0 : this.arena.binding(t.residual)), o = Ae(t.b.runtimeRecord.layout);
		let s;
		try {
			const i = t.preparedPaletteWeight, u = i === void 0 ? this.createInlinePaletteWeight(t, r.specialization, o) : this.requirePreparedPaletteWeight(t, r.specialization, i);
			s = u.preparation;
			const l = this.device.createBindGroup({
				label: `${t.label}-fp32-bindings`,
				layout: r.layout,
				entries: [
					{
						binding: 0,
						resource: this.arena.binding(t.a)
					},
					{
						binding: 1,
						resource: u.binding
					},
					{
						binding: 2,
						resource: this.arena.binding(t.output)
					},
					...n === void 0 ? [] : [{
						binding: 3,
						resource: n
					}]
				]
			});
			return new zd(t.label, t.output, r.pipeline, l, a.workgroups, t.rows, t.inner, t.columns, r.specialization.weightLayout, this.executionProfile.kernelBackend, s);
		} catch (i) {
			throw s?.destroy(), i;
		}
	}
	createPreparedPaletteWeight(t, r) {
		if (this.destroyed) throw new Error("Parakeet FP32 GEMM kernel was destroyed");
		if (t.preparedPaletteWeight !== void 0) throw new Error(`${t.label} cannot prepare an already prepared weight`);
		jo(t);
		const a = Ho(this.specializedPipelines, t);
		Vo(t, a.specialization);
		const n = Ae(t.b.runtimeRecord.layout);
		if (n === void 0) throw new Error(`${t.label} is not a palette-compressed weight`);
		const o = this.createPaletteWeight(t, a.specialization, n, r);
		return {
			source: t.b,
			palette: t.bPalette,
			paletteGroupColumns: t.paletteGroupColumns,
			inner: t.inner,
			columns: t.columns,
			runtimeLayout: a.specialization.weightLayout,
			binding: o.binding,
			preparation: o.preparation
		};
	}
	createInlinePaletteWeight(t, r, a) {
		return a === void 0 ? { binding: t.b.binding } : this.createPaletteWeight(t, r, a, 0);
	}
	createPaletteWeight(t, r, a, n) {
		const o = t.inner * t.columns * Float32Array.BYTES_PER_ELEMENT;
		if (!Number.isSafeInteger(n) || n < 0 || n % this.device.limits.minStorageBufferOffsetAlignment !== 0 || n + o > 17301504) throw new RangeError(`${t.label} has an invalid FP32 transient palette scratch slice`);
		const s = {
			buffer: this.dequantizedWeightScratch,
			offset: n,
			size: o
		}, i = t.bPalette, u = {
			label: `${t.label}-fp32-palette-expand`,
			source: t.b.binding,
			palette: i.binding,
			target: s,
			scalarCount: t.inner * t.columns,
			columns: t.columns,
			paletteBits: a,
			paletteGroupColumns: t.paletteGroupColumns,
			paletteGroups: i.runtimeRecord.storageShape[0],
			runtimeLayout: r.weightLayout
		}, l = this.paletteExpander.createPooledDispatch(u, this.paletteParameterPool.bindingFor(u));
		return this.transientPaletteDispatchCountValue += 1, this.transientPaletteExpandedBytesValue += o, {
			binding: s,
			preparation: l
		};
	}
	requirePreparedPaletteWeight(t, r, a) {
		if (a.source !== t.b || a.palette !== t.bPalette || a.paletteGroupColumns !== t.paletteGroupColumns || a.inner !== t.inner || a.columns !== t.columns || a.runtimeLayout !== r.weightLayout) throw new Error(`${t.label} has a mismatched prepared FP32 palette weight`);
		return { binding: a.binding };
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.paletteParameterPool.destroy(), this.dequantizedWeightScratch.destroy());
	}
};
function jo(e) {
	if (!Number.isSafeInteger(e.rows) || e.rows <= 0 || !Number.isSafeInteger(e.inner) || e.inner <= 0 || e.inner % 32 !== 0 || !Number.isSafeInteger(e.columns) || e.columns <= 0 || e.columns % Q !== 0) throw new RangeError(`Unsupported FP32 GEMM shape for ${e.label}`);
	const t = e.inner * e.columns, r = e.b.sourceRecord, a = Ae(r.layout);
	if (r.logicalShape.join(",") !== `${e.inner},${e.columns}`) throw new Error(`${e.label} FP32 weight package does not match K=${e.inner}, N=${e.columns}`);
	if (a === void 0 || r.dtype !== "uint32") throw new Error(`${e.label} has an unsupported FP32 weight format`);
	const n = a === 5 ? 32 : 16, o = a === 5 ? 5 : 3;
	if (t % n !== 0) throw new Error(`${e.label} FP32 palette codes are not group aligned`);
	const s = t / n;
	if (r.byteLength !== s * o * Uint32Array.BYTES_PER_ELEMENT || r.storageShape.join(",") !== `${s},${o}`) throw new Error(`${e.label} has invalid packed FP32 palette indices`);
}
function Di(e) {
	return [
		e.rows,
		e.inner,
		e.columns,
		e.activation,
		e.hasBias ? "bias" : "no-bias",
		e.residualScale === null ? "no-residual" : `residual-${e.residualScale}`
	].join(":");
}
function Ho(e, t) {
	if (t.residual === void 0 && t.residualScale !== void 0) throw new Error(`${t.label} supplies a residual scale without a residual`);
	const r = {
		rows: t.rows,
		inner: t.inner,
		columns: t.columns,
		activation: t.activation ?? "none",
		hasBias: t.bias !== void 0,
		residualScale: t.residual === void 0 ? null : t.residualScale ?? 1
	}, a = e.get(Di(r));
	if (a === void 0) throw new Error(`${t.label} is not a fixed production FP32 GEMM signature: M=${r.rows}, K=${r.inner}, N=${r.columns}, activation=${r.activation}, bias=${r.hasBias}, residualScale=${r.residualScale ?? "none"}`);
	return a;
}
function Vo(e, t) {
	const r = e.b.runtimeRecord, a = Ae(r.layout);
	if (a !== void 0) {
		const o = e.b.sourceRecord, s = Ae(o.layout), i = e.bPalette, u = e.paletteGroupColumns, l = 1 << a, c = i?.runtimeRecord.storageShape[0];
		if (s !== a || r.dtype !== "uint32" || r.layout !== o.layout || r.logicalShape.join(",") !== `${e.inner},${e.columns}` || r.storageShape.join(",") !== o.storageShape.join(",") || r.byteLength !== o.byteLength || i === void 0 || i.sourceRecord.dtype !== "float32" || i.sourceRecord.layout !== "output-group-by-palette-lut" || i.runtimeRecord.dtype !== "float32" || i.runtimeRecord.layout !== "output-group-by-palette-lut" || i.runtimeRecord.logicalShape.join(",") !== i.sourceRecord.logicalShape.join(",") || i.runtimeRecord.storageShape.join(",") !== `${c},${l}` || i.runtimeRecord.byteLength !== c * l * Float32Array.BYTES_PER_ELEMENT || !Number.isSafeInteger(u) || u <= 0 || u * c !== e.columns) throw new Error(`${e.label} has invalid transient FP32 palette weights`);
		if (e.inner * e.columns * Float32Array.BYTES_PER_ELEMENT > 17301504) throw new Error(`${e.label} exceeds transient FP32 palette scratch`);
		t.weightLayout === "n128-k32-tile-major-f32" && co(e.inner, e.columns);
		return;
	}
	const n = t.weightLayout === "n128-k32-tile-major-f32" ? co(e.inner, e.columns) : [e.inner, e.columns];
	if (r.dtype !== "float32" || r.layout !== t.weightLayout || r.logicalShape.join(",") !== `${e.inner},${e.columns}` || r.storageShape.join(",") !== n.join(",") || r.byteLength !== e.inner * e.columns * Float32Array.BYTES_PER_ELEMENT || e.bPalette !== void 0 || e.paletteGroupColumns !== void 0) throw new Error(`${e.label} has invalid ${t.weightLayout} weights`);
}
async function jd(e, t) {
	const r = await Promise.all(Do.map(async (n) => {
		const o = t === "portable" ? "-portable" : "", s = e.createBindGroupLayout({
			label: `parakeet-fp32-gemm-${n.label}${o}-bindings`,
			entries: [
				Ye(0, !1),
				Ye(1, !0),
				Ye(2, !1),
				...n.hasBias ? [Ye(3, !0)] : n.residualScale === null ? [] : [Ye(3, !1)]
			]
		}), i = e.createPipelineLayout({ bindGroupLayouts: [s] }), u = {
			specialization: n,
			pipeline: t === "subgroups" ? await Hd(e, i, n) : await Vd(e, i, n),
			layout: s
		};
		return [Di(n), u];
	})), a = new Map(r);
	if (a.size !== Do.length) throw new Error("Duplicate fixed production FP32 GEMM specialization");
	return a;
}
async function Hd(e, t, r) {
	const a = `parakeet-fp32-gemm-${r.label}`, n = e.createShaderModule({
		label: a,
		code: Gd(r)
	}), o = (await n.getCompilationInfo()).messages.filter((s) => s.type === "error");
	if (o.length > 0) throw new Error(`${a} WGSL failed: ` + o.map((s) => `${s.lineNum}:${s.linePos} ${s.message}`).join("; "));
	return e.createComputePipelineAsync({
		label: a,
		layout: t,
		compute: {
			module: n,
			entryPoint: "main"
		}
	});
}
async function Vd(e, t, r) {
	const a = `parakeet-fp32-gemm-${r.label}-portable`, n = e.createShaderModule({
		label: a,
		code: Dd(r)
	}), o = (await n.getCompilationInfo()).messages.filter((s) => s.type === "error");
	if (o.length > 0) throw new Error(`${a} WGSL failed: ` + o.map((s) => `${s.lineNum}:${s.linePos} ${s.message}`).join("; "));
	return e.createComputePipelineAsync({
		label: a,
		layout: t,
		compute: {
			module: n,
			entryPoint: "main"
		}
	});
}
const vr = 256, Gt = 32, Xt = vr / Gt;
var Kd = class {
	label;
	output;
	pipeline;
	bindGroup;
	rows;
	destroyed = !1;
	constructor(e, t, r, a, n) {
		this.label = e, this.output = t, this.pipeline = r, this.bindGroup = a, this.rows = n;
	}
	encode(e, t, r) {
		if (this.destroyed) throw new Error(`${this.label} was destroyed`);
		const a = r?.rows ?? this.rows;
		if (!Number.isSafeInteger(a) || a <= 0 || a > this.rows) throw new RangeError(`${this.label} active rows must be in [1, ${this.rows}]`);
		const n = e.beginComputePass(t === void 0 ? { label: this.label } : {
			label: this.label,
			timestampWrites: t
		});
		n.setPipeline(this.pipeline), n.setBindGroup(0, this.bindGroup), n.dispatchWorkgroups(a), n.end();
	}
	destroy() {
		this.destroyed || (this.destroyed = !0);
	}
}, Ko = class zi {
	device;
	arena;
	pipeline;
	layout;
	parameterPool;
	executionProfile;
	destroyed = !1;
	constructor(t, r, a, n, o, s) {
		this.device = t, this.arena = r, this.pipeline = a, this.layout = n, this.parameterPool = o, this.executionProfile = s;
	}
	get uniformParameterPoolBytes() {
		return this.parameterPool.byteLength;
	}
	get uniformParameterPoolUsedSlots() {
		return this.parameterPool.usedSlots;
	}
	static async create(t, r, a, n = J) {
		if (n.kernelBackend === "subgroups" && !t.features.has("subgroups")) throw new Error("Parakeet LayerNorm requires WebGPU subgroups");
		if (n.precision === "fp16" && !t.features.has("shader-f16")) throw new Error("Parakeet FP16 LayerNorm requires WebGPU shader-f16");
		const o = n.kernelBackend === "portable" ? n.precision === "fp16" ? "parakeet-layernorm-portable" : "parakeet-layernorm-fp32-portable" : n.precision === "fp16" ? "parakeet-layernorm" : "parakeet-layernorm-fp32", s = t.createBindGroupLayout({
			label: "parakeet-layernorm-bindings",
			entries: [
				Jr(0, !1),
				Jr(1, !0),
				Jr(2, !0),
				Jr(3, !1),
				{
					binding: 4,
					visibility: GPUShaderStage.COMPUTE,
					buffer: { type: "uniform" }
				}
			]
		}), i = t.createShaderModule({
			label: o,
			code: Zd(n)
		}), u = (await i.getCompilationInfo()).messages.filter((d) => d.type === "error");
		if (u.length > 0) throw new Error(`LayerNorm WGSL failed: ${u.map((d) => d.message).join("; ")}`);
		const l = await t.createComputePipelineAsync({
			label: o,
			layout: t.createPipelineLayout({ bindGroupLayouts: [s] }),
			compute: {
				module: i,
				entryPoint: "main"
			}
		}), c = new tr(t, 16, a, "parakeet-layernorm-parameter-pool");
		return new zi(t, r, l, s, c, n);
	}
	createDispatch(t) {
		if (!Number.isSafeInteger(t.rows) || !Number.isSafeInteger(t.channels) || t.rows <= 0 || t.channels <= 0 || t.channels % 4 !== 0) throw new RangeError(`Invalid LayerNorm shape for ${t.label}`);
		const r = Yd(this.executionProfile), a = Qo([
			t.rows,
			t.channels,
			r
		], `${t.label} LayerNorm activation`);
		Yo(t.input, a, "input", t.label), Yo(t.output, a, "output", t.label);
		const n = Qo([t.channels, Float32Array.BYTES_PER_ELEMENT], `${t.label} LayerNorm affine`);
		Xo(t.gamma, [t.channels], n, `${t.label} gamma`), Xo(t.beta, [t.channels], n, `${t.label} beta`);
		const o = /* @__PURE__ */ new ArrayBuffer(16);
		new Uint32Array(o, 0, 2).set([t.rows, t.channels]), new Float32Array(o, 8, 1)[0] = t.epsilon ?? 1e-5;
		const s = this.parameterPool.bindingFor(t.label, o), i = this.device.createBindGroup({
			label: `${t.label}-bindings`,
			layout: this.layout,
			entries: [
				{
					binding: 0,
					resource: this.arena.binding(t.input)
				},
				{
					binding: 1,
					resource: t.gamma.binding
				},
				{
					binding: 2,
					resource: t.beta.binding
				},
				{
					binding: 3,
					resource: this.arena.binding(t.output)
				},
				{
					binding: 4,
					resource: s
				}
			]
		});
		return new Kd(t.label, t.output, this.pipeline, i, t.rows);
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.parameterPool.destroy());
	}
};
function Yd(e) {
	return e.precision === "fp16" ? 2 : 4;
}
function Yo(e, t, r, a) {
	if (e.byteLength < t) throw new RangeError(`${a} ${r} needs ${t} bytes; arena slice has ${e.byteLength}`);
}
function Xo(e, t, r, a) {
	const n = e.runtimeRecord;
	if (n.dtype !== "float32" || n.layout !== "channel" || n.byteLength !== r || !Zo(n.logicalShape, t) || !Zo(n.storageShape, t)) throw new Error(`${a} must be float32 channel logical/storage [${t.join(",")}], ${r} bytes`);
}
function Zo(e, t) {
	return e.length === t.length && e.every((r, a) => r === t[a]);
}
function Qo(e, t) {
	const r = e.reduce((a, n) => a * n, 1);
	if (!Number.isSafeInteger(r) || r <= 0) throw new RangeError(`${t} byte length exceeds the safe integer range`);
	return r;
}
function Jr(e, t) {
	return {
		binding: e,
		visibility: GPUShaderStage.COMPUTE,
		buffer: { type: t ? "read-only-storage" : "storage" }
	};
}
const un = `
enable f16;
enable subgroups;

struct Params {
  rows: u32,
  channels: u32,
  epsilon: f32,
  _pad: u32,
};

@group(0) @binding(0) var<storage, read_write> input: array<vec4<f16>>;
@group(0) @binding(1) var<storage, read> gamma: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> beta: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read_write> output: array<vec4<f16>>;
@group(0) @binding(4) var<uniform> params: Params;

var<workgroup> subgroup_sum: array<f32, ${Xt}>;
var<workgroup> subgroup_square: array<f32, ${Xt}>;
var<workgroup> mean_shared: f32;
var<workgroup> inverse_std_shared: f32;

@compute @workgroup_size(${vr}, 1, 1)
fn main(
  @builtin(local_invocation_index) lane: u32,
  @builtin(subgroup_invocation_id) subgroup_lane: u32,
  @builtin(subgroup_id) subgroup_slot: u32,
  @builtin(subgroup_size) subgroup_size: u32,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let row = group.x;
  if (row >= params.rows || subgroup_size != ${Gt}u) {
    return;
  }

  let vectors = params.channels / 4u;
  var sum = 0.0;
  var square = 0.0;
  for (var vector = lane; vector < vectors; vector += ${vr}u) {
    let value = vec4<f32>(input[row * vectors + vector]);
    sum += dot(value, vec4<f32>(1.0));
    square += dot(value, value);
  }
  let local_sum = subgroupAdd(sum);
  let local_square = subgroupAdd(square);
  if (subgroup_lane == 0u) {
    subgroup_sum[subgroup_slot] = local_sum;
    subgroup_square[subgroup_slot] = local_square;
  }
  workgroupBarrier();
  if (lane == 0u) {
    var total_sum = 0.0;
    var total_square = 0.0;
    for (
      var subgroup = 0u;
      subgroup < ${Xt}u;
      subgroup += 1u
    ) {
      total_sum += subgroup_sum[subgroup];
      total_square += subgroup_square[subgroup];
    }
    let inverse_channels = 1.0 / f32(params.channels);
    let mean = total_sum * inverse_channels;
    let variance = max(
      total_square * inverse_channels - mean * mean,
      0.0
    );
    mean_shared = mean;
    inverse_std_shared = inverseSqrt(variance + params.epsilon);
  }
  workgroupBarrier();
  let mean = workgroupUniformLoad(&mean_shared);
  let inverse_std = workgroupUniformLoad(&inverse_std_shared);
  for (var vector = lane; vector < vectors; vector += ${vr}u) {
    let value = vec4<f32>(input[row * vectors + vector]);
    let normalized = (value - vec4<f32>(mean)) * inverse_std;
    let affine = normalized * gamma[vector] + beta[vector];
    output[row * vectors + vector] = vec4<f16>(affine);
  }
}
`, Xd = ji(un);
let ja, Jo;
function Zd(e = J) {
	return e.kernelBackend === "portable" ? (ja ??= Qd(un), e.precision === "fp16" ? ja : (Jo ??= ji(ja), Jo)) : e.precision === "fp16" ? un : Xd;
}
function ji(e) {
	return e.replace(`enable f16;
`, "").replaceAll("f16", "f32").replaceAll("0.0h", "0.0");
}
function Qd(e) {
	let t = ea(e, `enable subgroups;
`, "");
	t = ea(t, `var<workgroup> subgroup_sum: array<f32, ${Xt}>;
var<workgroup> subgroup_square: array<f32, ${Xt}>;`, `var<workgroup> moments: array<vec2<f32>, ${vr}>;`), t = ea(t, `  @builtin(local_invocation_index) lane: u32,
  @builtin(subgroup_invocation_id) subgroup_lane: u32,
  @builtin(subgroup_id) subgroup_slot: u32,
  @builtin(subgroup_size) subgroup_size: u32,
  @builtin(workgroup_id) group: vec3<u32>,`, `  @builtin(local_invocation_index) lane: u32,
  @builtin(workgroup_id) group: vec3<u32>,`), t = ea(t, `  if (row >= params.rows || subgroup_size != ${Gt}u) {`, "  if (row >= params.rows) {");
	const r = t.indexOf("  let local_sum = subgroupAdd(sum);"), a = t.indexOf("  let mean = workgroupUniformLoad(&mean_shared);", r);
	if (r < 0 || a < 0) throw new Error("Unable to construct portable LayerNorm reduction");
	const n = `  moments[lane] = vec2<f32>(sum, square);
  workgroupBarrier();
  let virtual_lane = lane & ${Gt - 1}u;
  for (var offset = 1u; offset < ${Gt}u; offset *= 2u) {
    if ((virtual_lane & (offset * 2u - 1u)) == 0u) {
      moments[lane] += moments[lane + offset];
    }
    workgroupBarrier();
  }
  if (lane == 0u) {
    var totals = vec2<f32>(0.0);
    for (
      var virtual_group = 0u;
      virtual_group < ${Xt}u;
      virtual_group += 1u
    ) {
      totals += moments[virtual_group * ${Gt}u];
    }
    let inverse_channels = 1.0 / f32(params.channels);
    let mean = totals.x * inverse_channels;
    let variance = max(
      totals.y * inverse_channels - mean * mean,
      0.0
    );
    mean_shared = mean;
    inverse_std_shared = inverseSqrt(variance + params.epsilon);
  }
  workgroupBarrier();
`;
	return t.slice(0, r) + n + t.slice(a);
}
function ea(e, t, r) {
	if (!e.includes(t)) throw new Error(`Unable to construct portable LayerNorm shader: ${t}`);
	return e.replace(t, r);
}
const le = 3, je = 2, rt = 1, Oe = 8, Fe = 2, be = 16, Bn = Oe * Fe * be, ft = 8, Jd = Oe * Fe * ft;
const ln = 1501, cn = 128, dn = 751, hn = 64, es = 376, ts = 32, qt = 256, ut = qt / 4, kr = 17, Hi = 5, xr = kr * Hi * be, fn = kr * Hi * ft, eh = xr * 4 * Uint16Array.BYTES_PER_ELEMENT + 2 * Uint32Array.BYTES_PER_ELEMENT, th = fn * 4 * Float32Array.BYTES_PER_ELEMENT + 2 * Uint32Array.BYTES_PER_ELEMENT, Pr = 256;
const rh = "kh-kw-output-channel-vec4", Vi = "kh-kw-channel-vec4", pn = "output-channel";
function ot(e) {
	return xe(e, "subsampling input dimension"), Math.floor((e + 2 * rt - le) / je) + 1;
}
function ah(e, t = J) {
	return sh(e, t);
}
function nh(e, t = J) {
	if (xe(e.batchSize, "batchSize"), e.inputHeight !== ln || e.inputWidth !== cn || e.channels !== qt) throw new RangeError("Fused conv0+depthwise2 requires fixed [batch,1501,128,256]");
	const r = e.channels / 4, a = ot(ot(e.inputHeight)), n = ot(ot(e.inputWidth)), o = Ln(t), s = t.precision === "fp16" ? be : ft;
	return {
		...e,
		conv0Height: dn,
		conv0Width: hn,
		outputHeight: a,
		outputWidth: n,
		channelVectors: r,
		inputByteLength: e.batchSize * e.inputHeight * e.inputWidth * Float32Array.BYTES_PER_ELEMENT,
		outputByteLength: e.batchSize * a * n * e.channels * o,
		weightByteLength: le * le * e.channels * o,
		biasByteLength: e.channels * Float32Array.BYTES_PER_ELEMENT,
		workgroups: [
			Math.ceil(n / Oe),
			Math.ceil(a / Fe),
			Math.ceil(e.batchSize * r / s)
		],
		workgroupStorageBytes: Ji(t)
	};
}
var Ki = class {
	label;
	output;
	outputHeight;
	outputWidth;
	pipeline;
	bindGroup;
	workgroups;
	destroyed = !1;
	constructor(e, t, r, a, n, o, s) {
		this.label = e, this.output = t, this.outputHeight = r, this.outputWidth = a, this.pipeline = n, this.bindGroup = o, this.workgroups = s;
	}
	encode(e, t) {
		if (this.destroyed) throw new Error(`${this.label} was destroyed`);
		const r = e.beginComputePass(t === void 0 ? { label: this.label } : {
			label: this.label,
			timestampWrites: t
		});
		r.setPipeline(this.pipeline), r.setBindGroup(0, this.bindGroup), r.dispatchWorkgroups(...this.workgroups), r.end();
	}
	destroy() {
		this.destroyed || (this.destroyed = !0);
	}
}, rs = class Yi {
	device;
	arena;
	pipeline;
	layout;
	parameterPool;
	executionProfile;
	destroyed = !1;
	constructor(t, r, a, n, o, s) {
		this.device = t, this.arena = r, this.pipeline = a, this.layout = n, this.parameterPool = o, this.executionProfile = s;
	}
	get uniformParameterPoolBytes() {
		return this.parameterPool.byteLength;
	}
	get uniformParameterPoolUsedSlots() {
		return this.parameterPool.usedSlots;
	}
	static async create(t, r, a, n = J) {
		Qi(t, n);
		const o = Ji(n);
		if (t.limits.maxComputeWorkgroupStorageSize < o) throw new Error(`Fused subsampling requires ${o} bytes of workgroup storage`);
		if (t.limits.maxStorageBuffersPerShaderStage < 7) throw new Error("Fused subsampling requires seven storage bindings");
		const s = t.createBindGroupLayout({
			label: "parakeet-subsampling-fused-conv0-depthwise2-bindings",
			entries: [
				Re(0, !1),
				Re(1, !0),
				Re(2, !0),
				Re(3, !0),
				Re(4, !0),
				Re(5, !1),
				Re(6, !1),
				{
					binding: 7,
					visibility: GPUShaderStage.COMPUTE,
					buffer: { type: "uniform" }
				}
			]
		}), i = await An(t, s, n.precision === "fp16" ? "parakeet-subsampling-fused-conv0-depthwise2" : "parakeet-subsampling-fused-conv0-depthwise2-fp32", ph(n)), u = new tr(t, 16, a, "parakeet-subsampling-fused-parameter-pool");
		return new Yi(t, r, i, s, u, n);
	}
	createDispatch(t) {
		const r = nh(t, this.executionProfile);
		vt(t.input, r.inputByteLength, "input", t.label), vt(t.output, r.outputByteLength, "output", t.label), ch(t), Dt(t.conv0Weights, _n(this.executionProfile), [
			le,
			le,
			qt
		], rh, r.weightByteLength, `${t.label} conv0 weights`), Dt(t.conv0Bias, "float32", [qt], pn, r.biasByteLength, `${t.label} conv0 bias`), Dt(t.depthwiseWeights, _n(this.executionProfile), [
			le,
			le,
			qt
		], Vi, r.weightByteLength, `${t.label} depthwise2 weights`), Dt(t.depthwiseBias, "float32", [qt], pn, r.biasByteLength, `${t.label} depthwise2 bias`), Tn(this.device, r.workgroups, t.label);
		const a = this.parameterPool.bindingFor(t.label, new Uint32Array([
			t.batchSize,
			t.validLengthBatchOffset,
			0,
			0
		])), n = this.device.createBindGroup({
			label: `${t.label}-bindings`,
			layout: this.layout,
			entries: [
				{
					binding: 0,
					resource: this.arena.binding(t.input)
				},
				{
					binding: 1,
					resource: t.conv0Weights.binding
				},
				{
					binding: 2,
					resource: t.conv0Bias.binding
				},
				{
					binding: 3,
					resource: t.depthwiseWeights.binding
				},
				{
					binding: 4,
					resource: t.depthwiseBias.binding
				},
				{
					binding: 5,
					resource: this.arena.binding(t.output)
				},
				{
					binding: 6,
					resource: this.arena.binding(t.validLengths)
				},
				{
					binding: 7,
					resource: a
				}
			]
		});
		return new Ki(t.label, t.output, r.outputHeight, r.outputWidth, this.pipeline, n, r.workgroups);
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.parameterPool.destroy());
	}
}, as = class Xi {
	device;
	arena;
	pipeline;
	layout;
	parameterPool;
	executionProfile;
	destroyed = !1;
	constructor(t, r, a, n, o, s) {
		this.device = t, this.arena = r, this.pipeline = a, this.layout = n, this.parameterPool = o, this.executionProfile = s;
	}
	get uniformParameterPoolBytes() {
		return this.parameterPool.byteLength;
	}
	get uniformParameterPoolUsedSlots() {
		return this.parameterPool.usedSlots;
	}
	static async create(t, r, a, n = J) {
		Qi(t, n);
		const o = ih(t, "parakeet-subsampling-depthwise"), s = await An(t, o, n.precision === "fp16" ? "parakeet-subsampling-depthwise" : "parakeet-subsampling-depthwise-fp32", _h(n)), i = new tr(t, 48, a, "parakeet-subsampling-depthwise-parameter-pool");
		return new Xi(t, r, s, o, i, n);
	}
	createDispatch(t) {
		const r = ah(t, this.executionProfile);
		vt(t.input, r.inputByteLength, "input", t.label), lh(t), vt(t.output, r.outputByteLength, "output", t.label), Dt(t.weights, _n(this.executionProfile), [
			le,
			le,
			t.channels
		], Vi, r.weightByteLength, `${t.label} weights`), Dt(t.bias, "float32", [t.channels], pn, r.biasByteLength, `${t.label} bias`), Tn(this.device, r.workgroups, t.label);
		const a = this.parameterPool.bindingFor(t.label, uh(t, r)), n = this.device.createBindGroup({
			label: `${t.label}-bindings`,
			layout: this.layout,
			entries: [
				{
					binding: 0,
					resource: this.arena.binding(t.input)
				},
				{
					binding: 1,
					resource: t.weights.binding
				},
				{
					binding: 2,
					resource: t.bias.binding
				},
				{
					binding: 3,
					resource: this.arena.binding(t.output)
				},
				{
					binding: 4,
					resource: this.arena.binding(t.validLengths)
				},
				{
					binding: 5,
					resource: a
				}
			]
		});
		return new Ki(t.label, t.output, r.outputHeight, r.outputWidth, this.pipeline, n, r.workgroups);
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.parameterPool.destroy());
	}
}, oh = class {
	label;
	pipeline;
	bindGroup;
	workgroups;
	destroyed = !1;
	constructor(e, t, r, a) {
		this.label = e, this.pipeline = t, this.bindGroup = r, this.workgroups = a;
	}
	encode(e, t) {
		if (this.destroyed) throw new Error(`${this.label} was destroyed`);
		const r = e.beginComputePass(t === void 0 ? { label: this.label } : {
			label: this.label,
			timestampWrites: t
		});
		r.setPipeline(this.pipeline), r.setBindGroup(0, this.bindGroup), r.dispatchWorkgroups(...this.workgroups), r.end();
	}
	destroy() {
		this.destroyed || (this.destroyed = !0);
	}
}, ns = class Zi {
	device;
	arena;
	pipeline;
	layout;
	parameterPool;
	executionProfile;
	destroyed = !1;
	constructor(t, r, a, n, o, s) {
		this.device = t, this.arena = r, this.pipeline = a, this.layout = n, this.parameterPool = o, this.executionProfile = s;
	}
	get uniformParameterPoolBytes() {
		return this.parameterPool.byteLength;
	}
	get uniformParameterPoolUsedSlots() {
		return this.parameterPool.usedSlots;
	}
	static async create(t, r, a, n = J) {
		if (n.precision === "fp16" && !t.features.has("shader-f16")) throw new Error("Parakeet subsampling mask requires WebGPU shader-f16");
		if (t.limits.maxComputeInvocationsPerWorkgroup < Pr || t.limits.maxComputeWorkgroupSizeX < Pr) throw new Error(`Parakeet subsampling mask requires a ${Pr}-lane workgroup`);
		const o = t.createBindGroupLayout({
			label: "parakeet-subsampling-time-mask-bindings",
			entries: [
				Re(0, !1),
				Re(1, !1),
				{
					binding: 2,
					visibility: GPUShaderStage.COMPUTE,
					buffer: { type: "uniform" }
				}
			]
		}), s = await An(t, o, n.precision === "fp16" ? "parakeet-subsampling-time-mask" : "parakeet-subsampling-time-mask-fp32", mh(n)), i = new tr(t, 32, a, "parakeet-subsampling-mask-parameter-pool");
		return new Zi(t, r, s, o, i, n);
	}
	createDispatch(t) {
		if (xe(t.batchSize, "batchSize"), xe(t.height, "height"), xe(t.width, "width"), xe(t.channels, "channels"), t.channels % 4 !== 0) throw new RangeError("Subsampling mask channels must be divisible by four");
		if (!Number.isSafeInteger(t.validLengthBatchOffset) || t.validLengthBatchOffset < 0) throw new RangeError(`${t.label} valid-length batch offset must be non-negative`);
		xe(t.validLengthSubsamplingSteps, `${t.label} valid-length subsampling steps`);
		const r = t.channels / 4, a = gr([
			t.batchSize,
			t.height,
			t.width,
			r
		], "subsampling mask vectors") * 4 * Ln(this.executionProfile);
		vt(t.values, a, "values", t.label), vt(t.validLengths, (t.validLengthBatchOffset + t.batchSize) * Uint32Array.BYTES_PER_ELEMENT, "valid lengths", t.label);
		const n = [
			t.height,
			t.batchSize,
			1
		];
		Tn(this.device, n, t.label);
		const o = this.parameterPool.bindingFor(t.label, new Uint32Array([
			t.batchSize,
			t.height,
			t.width,
			r,
			t.validLengthBatchOffset,
			t.validLengthSubsamplingSteps,
			0,
			0
		])), s = this.device.createBindGroup({
			label: `${t.label}-bindings`,
			layout: this.layout,
			entries: [
				{
					binding: 0,
					resource: this.arena.binding(t.values)
				},
				{
					binding: 1,
					resource: this.arena.binding(t.validLengths)
				},
				{
					binding: 2,
					resource: o
				}
			]
		});
		return new oh(t.label, this.pipeline, s, n);
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.parameterPool.destroy());
	}
};
function sh(e, t) {
	if (xe(e.batchSize, "batchSize"), xe(e.inputHeight, "inputHeight"), xe(e.inputWidth, "inputWidth"), xe(e.channels, "channels"), e.channels % 4 !== 0) throw new RangeError("Subsampling channels must be divisible by four");
	const r = ot(e.inputHeight), a = ot(e.inputWidth), n = e.channels / 4, o = Ln(t), s = gr([
		e.batchSize,
		e.inputHeight,
		e.inputWidth,
		e.channels,
		o
	], "subsampling input"), i = gr([
		e.batchSize,
		r,
		a,
		e.channels,
		o
	], "subsampling output");
	return {
		...e,
		outputHeight: r,
		outputWidth: a,
		channelVectors: n,
		inputByteLength: s,
		outputByteLength: i,
		weightByteLength: gr([
			le,
			le,
			e.channels,
			o
		], "subsampling weights"),
		biasByteLength: gr([e.channels, Float32Array.BYTES_PER_ELEMENT], "subsampling bias"),
		workgroups: [
			Math.ceil(a / Oe),
			Math.ceil(r / Fe),
			Math.ceil(e.batchSize * n / be)
		]
	};
}
function ih(e, t) {
	return e.createBindGroupLayout({
		label: `${t}-bindings`,
		entries: [
			Re(0, !1),
			Re(1, !0),
			Re(2, !0),
			Re(3, !1),
			Re(4, !1),
			{
				binding: 5,
				visibility: GPUShaderStage.COMPUTE,
				buffer: { type: "uniform" }
			}
		]
	});
}
async function An(e, t, r, a) {
	const n = e.createShaderModule({
		label: r,
		code: a
	}), o = (await n.getCompilationInfo()).messages.filter((s) => s.type === "error");
	if (o.length > 0) throw new Error(`${r} WGSL failed: ${o.map((s) => s.message).join("; ")}`);
	return e.createComputePipelineAsync({
		label: r,
		layout: e.createPipelineLayout({ bindGroupLayouts: [t] }),
		compute: {
			module: n,
			entryPoint: "main"
		}
	});
}
function uh(e, t) {
	return new Uint32Array([
		t.batchSize,
		t.inputHeight,
		t.inputWidth,
		t.outputHeight,
		t.outputWidth,
		t.channels,
		t.channelVectors,
		e.validLengthBatchOffset,
		e.validLengthSubsamplingSteps,
		0,
		0,
		0
	]);
}
function Qi(e, t) {
	if (t.precision === "fp16" && !e.features.has("shader-f16")) throw new Error("Parakeet subsampling requires WebGPU shader-f16");
	if (e.limits.maxComputeInvocationsPerWorkgroup < Bn || e.limits.maxComputeWorkgroupSizeX < Oe || e.limits.maxComputeWorkgroupSizeY < Fe || e.limits.maxComputeWorkgroupSizeZ < be) throw new Error(`Parakeet subsampling requires a ${Oe}x${Fe}x${be} compute workgroup`);
}
function Tn(e, t, r) {
	const a = e.limits.maxComputeWorkgroupsPerDimension;
	if (t.some((n) => n > a)) throw new RangeError(`${r} dispatch exceeds maxComputeWorkgroupsPerDimension`);
}
function vt(e, t, r, a) {
	if (e.byteLength < t) throw new RangeError(`${a} ${r} needs ${t} bytes; arena slice has ${e.byteLength}`);
}
function lh(e) {
	if (!Number.isSafeInteger(e.validLengthBatchOffset) || e.validLengthBatchOffset < 0) throw new RangeError(`${e.label} valid-length batch offset must be non-negative`);
	xe(e.validLengthSubsamplingSteps, `${e.label} valid-length subsampling steps`);
	const t = e.validLengthBatchOffset + e.batchSize;
	vt(e.validLengths, t * Uint32Array.BYTES_PER_ELEMENT, "valid lengths", e.label);
}
function ch(e) {
	if (!Number.isSafeInteger(e.validLengthBatchOffset) || e.validLengthBatchOffset < 0) throw new RangeError(`${e.label} valid-length batch offset must be non-negative`);
	vt(e.validLengths, (e.validLengthBatchOffset + e.batchSize) * Uint32Array.BYTES_PER_ELEMENT, "valid lengths", e.label);
}
function Dt(e, t, r, a, n, o) {
	const s = e.runtimeRecord, i = r.length === 3 ? [
		r[0],
		r[1],
		r[2] / 4,
		4
	] : r;
	if (s.dtype !== t || s.layout !== a || s.byteLength !== n || !os(s.logicalShape, r) || !os(s.storageShape, i)) throw new Error(`${o} must be ${t} ${a} logical [${r.join(",")}], storage [${i.join(",")}], ${n} bytes`);
}
function _n(e) {
	return e.precision === "fp16" ? "float16" : "float32";
}
function Ln(e) {
	return e.precision === "fp16" ? 2 : 4;
}
function Ji(e = J) {
	return e.precision === "fp16" ? eh : th;
}
function os(e, t) {
	return e.length === t.length && e.every((r, a) => r === t[a]);
}
function gr(e, t) {
	const r = e.reduce((a, n) => a * n, 1);
	if (!Number.isSafeInteger(r) || r <= 0) throw new RangeError(`${t} byte length exceeds the safe integer range`);
	return r;
}
function xe(e, t) {
	if (!Number.isSafeInteger(e) || e <= 0) throw new RangeError(`${t} must be a positive integer`);
}
function Re(e, t) {
	return {
		binding: e,
		visibility: GPUShaderStage.COMPUTE,
		buffer: { type: t ? "read-only-storage" : "storage" }
	};
}
const eu = `
enable f16;

struct Params {
  batch_size: u32,
  valid_length_batch_offset: u32,
  _pad0: u32,
  _pad1: u32,
};

@group(0) @binding(0) var<storage, read_write> fbank: array<f32>;
@group(0) @binding(1) var<storage, read> conv0_weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> conv0_bias: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> depthwise_weights: array<vec4<f16>>;
@group(0) @binding(4) var<storage, read> depthwise_bias: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read_write> output: array<vec4<f16>>;
@group(0) @binding(6) var<storage, read_write> valid_lengths: array<u32>;
@group(0) @binding(7) var<uniform> params: Params;

var<workgroup> conv0_tile: array<vec4<f16>, ${xr}>;
var<workgroup> valid_conv0_height: u32;
var<workgroup> valid_output_height: u32;

fn fused_subsampled_length(raw_length: u32, steps: u32) -> u32 {
  var length = raw_length;
  for (var step = 0u; step < steps; step += 1u) {
    length = (length + 1u) / 2u;
  }
  return length;
}

@compute @workgroup_size(${Oe}, ${Fe}, ${be})
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(local_invocation_index) lane: u32,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let packed_channel_base = group.z * ${be}u;
  let batch = packed_channel_base / ${ut}u;
  let channel_vector_base =
    packed_channel_base % ${ut}u;

  if (lane == 0u) {
    let raw_length =
      valid_lengths[params.valid_length_batch_offset + batch];
    valid_conv0_height = fused_subsampled_length(raw_length, 1u);
    valid_output_height = fused_subsampled_length(raw_length, 2u);
  }
  workgroupBarrier();
  let input_valid_height = workgroupUniformLoad(&valid_conv0_height);
  let output_valid_height = workgroupUniformLoad(&valid_output_height);

  for (
    var tile_index = lane;
    tile_index < ${xr}u;
    tile_index += ${Bn}u
  ) {
    let channel_in_group = tile_index % ${be}u;
    let spatial_index = tile_index / ${be}u;
    let tile_x = spatial_index % ${kr}u;
    let tile_y = spatial_index / ${kr}u;
    let conv0_x =
      i32(group.x * ${Oe * je}u + tile_x) - ${rt};
    let conv0_y =
      i32(group.y * ${Fe * je}u + tile_y) - ${rt};
    let channel_vector = channel_vector_base + channel_in_group;
    var rounded = vec4<f16>(0.0h);
    if (
      batch < params.batch_size &&
      channel_vector < ${ut}u &&
      conv0_x >= 0 &&
      conv0_x < ${hn} &&
      conv0_y >= 0 &&
      conv0_y < ${dn} &&
      conv0_y < i32(input_valid_height)
    ) {
      var sum = conv0_bias[channel_vector];
      for (var kernel_y = 0u; kernel_y < ${le}u; kernel_y += 1u) {
        let input_y =
          conv0_y * ${je} + i32(kernel_y) - ${rt};
        if (input_y < 0 || input_y >= ${ln}) {
          continue;
        }
        for (
          var kernel_x = 0u;
          kernel_x < ${le}u;
          kernel_x += 1u
        ) {
          let input_x =
            conv0_x * ${je} + i32(kernel_x) - ${rt};
          if (input_x < 0 || input_x >= ${cn}) {
            continue;
          }
          let input_index =
            (batch * ${cn}u + u32(input_x)) *
              ${ln}u +
            u32(input_y);
          let weight_index =
            (kernel_y * ${le}u + kernel_x) *
              ${ut}u +
            channel_vector;
          let value = fbank[input_index];
          sum = fma(
            vec4<f32>(conv0_weights[weight_index]),
            vec4<f32>(value),
            sum
          );
        }
      }
      rounded = vec4<f16>(max(sum, vec4<f32>(0.0)));
    }
    conv0_tile[tile_index] = rounded;
  }
  workgroupBarrier();

  let output_x = group.x * ${Oe}u + local_id.x;
  let output_y = group.y * ${Fe}u + local_id.y;
  let packed_batch_channel = packed_channel_base + local_id.z;
  let output_batch =
    packed_batch_channel / ${ut}u;
  let channel_vector =
    packed_batch_channel % ${ut}u;
  if (
    output_x >= ${ts}u ||
    output_y >= ${es}u ||
    output_batch >= params.batch_size
  ) {
    return;
  }
  let output_index =
    (
      (output_batch * ${es}u + output_y) *
        ${ts}u +
      output_x
    ) * ${ut}u + channel_vector;
  if (output_y >= output_valid_height) {
    output[output_index] = vec4<f16>(0.0h);
    return;
  }

  var sum = depthwise_bias[channel_vector];
  for (var kernel_y = 0u; kernel_y < ${le}u; kernel_y += 1u) {
    let input_y =
      i32(output_y * ${je}u + kernel_y) - ${rt};
    if (
      input_y < 0 ||
      input_y >= ${dn} ||
      input_y >= i32(input_valid_height)
    ) {
      continue;
    }
    for (var kernel_x = 0u; kernel_x < ${le}u; kernel_x += 1u) {
      let input_x =
        i32(output_x * ${je}u + kernel_x) - ${rt};
      if (input_x < 0 || input_x >= ${hn}) {
        continue;
      }
      let tile_x = local_id.x * ${je}u + kernel_x;
      let tile_y = local_id.y * ${je}u + kernel_y;
      let tile_index =
        (tile_y * ${kr}u + tile_x) *
          ${be}u +
        local_id.z;
      let weight_index =
        (kernel_y * ${le}u + kernel_x) *
          ${ut}u +
        channel_vector;
      sum = fma(
        vec4<f32>(conv0_tile[tile_index]),
        vec4<f32>(depthwise_weights[weight_index]),
        sum
      );
    }
  }
  output[output_index] = vec4<f16>(sum);
}
`, tu = `
enable f16;

struct Params {
  batch_size: u32,
  input_height: u32,
  input_width: u32,
  output_height: u32,
  output_width: u32,
  channels: u32,
  channel_vectors: u32,
  valid_length_batch_offset: u32,
  valid_length_subsampling_steps: u32,
  _pad0: u32,
  _pad1: u32,
  _pad2: u32,
};

@group(0) @binding(0) var<storage, read_write> input: array<vec4<f16>>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> bias: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read_write> output: array<vec4<f16>>;
@group(0) @binding(4) var<storage, read_write> valid_lengths: array<u32>;
@group(0) @binding(5) var<uniform> params: Params;

fn subsampled_length(raw_length: u32, steps: u32) -> u32 {
  var length = raw_length;
  for (var step = 0u; step < steps; step += 1u) {
    length = (length + 1u) / 2u;
  }
  return length;
}

@compute @workgroup_size(${Oe}, ${Fe}, ${be})
fn main(@builtin(global_invocation_id) global_id: vec3<u32>) {
  let packed_batch_channel = global_id.z;
  let total_batch_channels = params.batch_size * params.channel_vectors;
  if (
    global_id.x >= params.output_width ||
    global_id.y >= params.output_height ||
    packed_batch_channel >= total_batch_channels
  ) {
    return;
  }

  let batch = packed_batch_channel / params.channel_vectors;
  let channel_vector = packed_batch_channel % params.channel_vectors;
  let raw_valid_length =
    valid_lengths[params.valid_length_batch_offset + batch];
  let valid_input_height = subsampled_length(
    raw_valid_length,
    params.valid_length_subsampling_steps - 1u
  );
  let valid_output_height = subsampled_length(
    raw_valid_length,
    params.valid_length_subsampling_steps
  );
  let output_index =
    (
      (batch * params.output_height + global_id.y) * params.output_width
      + global_id.x
    ) * params.channel_vectors + channel_vector;
  if (global_id.y >= valid_output_height) {
    output[output_index] = vec4<f16>(0.0h);
    return;
  }
  var sum = bias[channel_vector];

  for (var kernel_y = 0u; kernel_y < ${le}u; kernel_y += 1u) {
    let input_y =
      i32(global_id.y * ${je}u + kernel_y) - ${rt};
    if (
      input_y < 0 ||
      input_y >= i32(params.input_height) ||
      input_y >= i32(valid_input_height)
    ) {
      continue;
    }
    for (var kernel_x = 0u; kernel_x < ${le}u; kernel_x += 1u) {
      let input_x =
        i32(global_id.x * ${je}u + kernel_x) - ${rt};
      if (input_x < 0 || input_x >= i32(params.input_width)) {
        continue;
      }
      let input_index =
        (
          (batch * params.input_height + u32(input_y)) * params.input_width
          + u32(input_x)
        ) * params.channel_vectors + channel_vector;
      let weight_index =
        (kernel_y * ${le}u + kernel_x) * params.channel_vectors
        + channel_vector;
      sum = fma(
        vec4<f32>(input[input_index]),
        vec4<f32>(weights[weight_index]),
        sum
      );
    }
  }

  output[output_index] = vec4<f16>(sum);
}
`, ru = `
enable f16;

struct Params {
  batch_size: u32,
  height: u32,
  width: u32,
  channel_vectors: u32,
  valid_length_batch_offset: u32,
  valid_length_subsampling_steps: u32,
  _pad0: u32,
  _pad: u32,
};

@group(0) @binding(0) var<storage, read_write> values: array<vec4<f16>>;
@group(0) @binding(1) var<storage, read_write> valid_lengths: array<u32>;
@group(0) @binding(2) var<uniform> params: Params;

fn subsampled_length(raw_length: u32, steps: u32) -> u32 {
  var length = raw_length;
  for (var step = 0u; step < steps; step += 1u) {
    length = (length + 1u) / 2u;
  }
  return length;
}

@compute @workgroup_size(${Pr}, 1, 1)
fn main(
  @builtin(local_invocation_index) lane: u32,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let frame = group.x;
  let batch = group.y;
  let vectors_per_frame = params.width * params.channel_vectors;
  let valid_height = subsampled_length(
    valid_lengths[params.valid_length_batch_offset + batch],
    params.valid_length_subsampling_steps
  );
  if (frame < valid_height) {
    return;
  }
  let frame_base =
    (batch * params.height + frame) * vectors_per_frame;
  for (
    var vector = lane;
    vector < vectors_per_frame;
    vector += ${Pr}u
  ) {
    values[frame_base + vector] = vec4<f16>(0.0h);
  }
}
`, dh = gh(eu), hh = Mn(tu), fh = Mn(ru);
function ph(e = J) {
	return e.precision === "fp16" ? eu : dh;
}
function _h(e = J) {
	return e.precision === "fp16" ? tu : hh;
}
function mh(e = J) {
	return e.precision === "fp16" ? ru : fh;
}
function gh(e) {
	let t = Mn(e);
	return t = lt(t, `@compute @workgroup_size(${Oe}, ${Fe}, ${be})`, `@compute @workgroup_size(${Oe}, ${Fe}, ${ft})`), t = lt(t, `var<workgroup> conv0_tile: array<vec4<f32>, ${xr}>;`, `var<workgroup> conv0_tile: array<vec4<f32>, ${fn}>;`), t = lt(t, `tile_index < ${xr}u`, `tile_index < ${fn}u`), t = lt(t, `tile_index += ${Bn}u`, `tile_index += ${Jd}u`), t = lt(t, `let packed_channel_base = group.z * ${be}u;`, `let packed_channel_base = group.z * ${ft}u;`), t = lt(t, `let channel_in_group = tile_index % ${be}u;`, `let channel_in_group = tile_index % ${ft}u;`), t = lt(t, `let spatial_index = tile_index / ${be}u;`, `let spatial_index = tile_index / ${ft}u;`), lt(t, `) *
          ${be}u +
        local_id.z;`, `) *
          ${ft}u +
        local_id.z;`);
}
function Mn(e) {
	return e.replace(`enable f16;
`, "").replaceAll("f16", "f32").replaceAll("0.0h", "0.0");
}
function lt(e, t, r) {
	if (!e.includes(t)) throw new Error(`Unable to construct FP32 subsampling shader: ${t}`);
	return e.replace(t, r);
}
const Ze = 1501;
const T = 1024, Tt = ul;
const au = 196, bh = au, nu = 1167589376, wh = nu * 2;
const ou = 15, $r = 376, Rr = 32, Br = 188, Zt = 16, Ar = Zt * 256, yh = Ar * T * Uint16Array.BYTES_PER_ELEMENT, su = 256 * 256 * Uint16Array.BYTES_PER_ELEMENT, Sh = 0, iu = yh, uu = iu + su;
if (uu + su !== 8650752) throw new Error("Subsampling palette weights do not fill their transient scratch");
const Eh = Ar * T * Float32Array.BYTES_PER_ELEMENT, lu = 256 * 256 * Float32Array.BYTES_PER_ELEMENT, vh = 0, cu = Eh, du = cu + lu;
if (du + lu !== 17301504) throw new Error("FP32 subsampling palette weights do not fill their transient scratch");
const ss = T * 3, is = T * 2, us = 375, ga = Float32Array.BYTES_PER_ELEMENT, kh = Uint16Array.BYTES_PER_ELEMENT, Ph = Float32Array.BYTES_PER_ELEMENT, ua = Uint32Array.BYTES_PER_ELEMENT, wt = 256, $h = 1e-5;
function Rh(e) {
	return {
		get portableF16LoadEncoding() {
			return e.portableLoadEncoding;
		},
		get transientPaletteParameterBytes() {
			return e.transientPaletteParameterBytes;
		},
		get transientPaletteParameterUsedSlots() {
			return e.transientPaletteParameterUsedSlots;
		},
		get transientPaletteDispatchCount() {
			return e.transientPaletteDispatchCount;
		},
		get transientPaletteExpandedBytes() {
			return e.transientPaletteExpandedBytes;
		},
		createDispatch(t) {
			return e.createDispatch(t);
		},
		createPreparedPaletteWeight(t, r) {
			return e.createPreparedPaletteWeight(t, r);
		}
	};
}
function Bh(e) {
	return {
		portableF16LoadEncoding: null,
		get transientPaletteParameterBytes() {
			return e.transientPaletteParameterBytes;
		},
		get transientPaletteParameterUsedSlots() {
			return e.transientPaletteParameterUsedSlots;
		},
		get transientPaletteDispatchCount() {
			return e.transientPaletteDispatchCount;
		},
		get transientPaletteExpandedBytes() {
			return e.transientPaletteExpandedBytes;
		},
		createDispatch(t) {
			return e.createDispatch(t);
		},
		createPreparedPaletteWeight(t, r) {
			return e.createPreparedPaletteWeight(t, r);
		}
	};
}
function Ah(e) {
	Cn(e, "featureLength");
	const t = ot(e), r = ot(t);
	return [
		t,
		r,
		ot(r)
	];
}
function Th(e) {
	if (e > 1501) throw new RangeError(`featureLength must not exceed ${Ze}`);
	return Ah(e)[2];
}
function hu(e, t = e.length) {
	if (Cn(t, "batchSize"), e.length !== t) throw new RangeError(`Expected ${t} feature lengths, got ${e.length}`);
	const r = new Uint32Array(t);
	for (let a = 0; a < t; a++) {
		const n = e[a];
		if (n === void 0) throw new RangeError(`Missing feature length ${a}`);
		r[a] = Th(n);
	}
	return r;
}
function ta(e) {
	if (!Number.isSafeInteger(e) || e <= 0 || e > 40) throw new RangeError("Encoder active batch must be in [1, 40]");
	return {
		batchSize: e,
		rows: e * 188,
		microbatchCount: Math.ceil(e / 3)
	};
}
function Lh(e, t, r) {
	if (!Number.isSafeInteger(t) || t < 0) throw new RangeError("Subsampling batch offset must be non-negative");
	Cn(r, "subsampling batch size");
	const a = t + r;
	if (!Number.isSafeInteger(a) || a > e.length) throw new RangeError("Subsampling batch slice exceeds valid lengths");
	let n = !1;
	for (let o = t; o < a; o++) {
		const s = e[o];
		if (s === void 0 || !Number.isSafeInteger(s) || s <= 0 || s > 188) throw new RangeError(`Encoder valid length ${o} must be in [1, 188]`);
		n ||= s < 188;
	}
	return n;
}
function Mh(e, t) {
	if (!Number.isSafeInteger(t) || t < 0 || t >= e.encoderSlots.length) throw new RangeError("Encoder input slot is out of range");
	const r = (t + 1) % e.encoderSlots.length, a = r, n = (a + 1) % e.encoderSlots.length;
	return {
		input: e.encoderSlots[t],
		alternate: e.encoderSlots[r],
		postFeedForward1: e.encoderSlots[a],
		moduleScratch: e.encoderSlots[n],
		bigTemporary: e.bigTemporary,
		feedForwardTemporary: e.feedForwardTemporary,
		attentionQkv: e.attentionQkv,
		attentionContext: e.attentionContext,
		convolutionPointwise: e.convolutionPointwise,
		convolutionOutput: e.convolutionOutput,
		outputSlot: a
	};
}
function Ch() {
	return {
		logicalDispatches: ou,
		layerNormPasses: 5,
		feedForward1MatrixPasses: 2,
		totalComputePasses: 23
	};
}
function Ih() {
	return Oh;
}
function xh() {
	const e = [{
		kind: "subsampling",
		label: "parakeet-encoder-subsampling",
		layerIndex: null
	}];
	for (let t = 0; t < 24; t += 1) e.push({
		kind: "conformer-layer",
		label: `parakeet-encoder-layer-${t.toString().padStart(2, "0")}`,
		layerIndex: t
	});
	if (e.push({
		kind: "projector",
		label: "parakeet-encoder-projector",
		layerIndex: null
	}), e.length !== 26) throw new Error("Encoder submission chunk count changed");
	return Object.freeze(e.map((t) => Object.freeze(t)));
}
const Oh = xh();
function Fh(e) {
	const t = e === "fp16" ? 2 : 4, r = [];
	let a = 0;
	const n = (s, i, u, l) => {
		const c = 188 * l, d = a * t, h = c * t;
		r.push({
			label: s,
			kind: i,
			layerIndex: u,
			rows: 188,
			channels: l,
			elementOffset: a,
			elementCount: c,
			byteOffset: d,
			byteLength: h
		}), a += c;
	};
	n("subsampling", "subsampling", null, T);
	for (let s = 0; s < 24; s += 1) n(`layer-${s.toString().padStart(2, "0")}`, "layer", s, T);
	n("projector", "projector", null, 640);
	const o = a * t;
	return {
		precision: e,
		elementBytes: t,
		elementCount: a,
		byteLength: o,
		widenedFloat32ByteLength: a * Float32Array.BYTES_PER_ELEMENT,
		checkpoints: r
	};
}
function Nh() {
	return {
		unconditionalPerMicrobatch: 5,
		conditionalFinalMasksPerMicrobatch: 1
	};
}
function Uh(e) {
	const r = [
		[16, 40],
		[48, 40],
		[32, 40],
		[16, 1],
		[32, 1],
		[16, 1]
	];
	return {
		bufferCount: 6,
		uniqueSlotCount: r.reduce((a, [, n]) => a + n, 0),
		byteLength: r.reduce((a, [n, o]) => a + ai(n, o, e).byteLength, 0)
	};
}
function fu(e = "fp16") {
	if (e === "fp32") return Wh();
	const t = kh, r = 40, a = 3, n = ve([r, 188], "encoder rows"), o = ve([
		n,
		T,
		t
	], "encoder slot bytes"), s = ve([
		n,
		Tt,
		t
	], "encoder big temporary bytes"), i = ve([
		n,
		Tt,
		t
	], "encoder feed-forward temporary bytes"), u = ve([
		n,
		640,
		t
	], "encoder projected output bytes"), l = x("encoder-slot-0", 0, o), c = x("feature-valid-lengths", pt(l), r * ua), d = x("encoder-valid-lengths", pt(c), r * ua), h = pt(d), f = x("fbank-feature-major", h, ve([
		r,
		128,
		Ze,
		ga
	], "feature input bytes")), p = ha(a, $r, Rr, 256 * t), _ = ha(a, Br, Zt, 256 * t), b = Math.max(p, _), w = pt(f), g = p, y = _, B = Math.max(g, y), k = gt(w + b, wt), O = k + B, A = x("encoder-slot-1", h, o), P = x("encoder-big-temporary", pt(A), s), F = x("encoder-feed-forward-temporary", P.byteOffset, i), pe = x("encoder-attention-qkv", P.byteOffset, o * 3), H = x("encoder-attention-context", P.byteOffset + o * 3, o), G = x("encoder-convolution-pointwise", P.byteOffset, o * 2), v = x("encoder-convolution-output", P.byteOffset + o * 2, o), V = x("encoder-projector-output", P.byteOffset, u), ce = P.byteOffset + P.byteLength, _e = {
		stage376: x("subsampling-stage-376", w, p),
		stage188: x("subsampling-stage-188", w, _),
		projected376: x("subsampling-projected-376", k, g),
		projected188: x("subsampling-projected-188", k, y)
	}, q = ve([
		188,
		T,
		t
	], "per-batch encoder bytes"), U = [];
	for (let Be = 1; Be <= r; Be++) {
		const ae = Be % a, ye = ae === 0 ? a : ae, Te = Be - ye;
		U.push({
			batchOffset: Te,
			batchSize: ye,
			output: x(`encoder-slot-0-batch-${Te}-size-${ye}`, l.byteOffset + Te * q, ye * q)
		});
	}
	const we = Array.from({ length: 24 }, (Be, ae) => (ae + 1) % 2), X = gt(Math.max(O, ce), wt);
	return {
		precision: e,
		batchSize: r,
		rows: n,
		intermediateChannels: Tt,
		subsamplingMicrobatchSize: a,
		byteLength: X,
		buffers: [{
			label: "parakeet-encoder-arena",
			byteLength: X
		}],
		featureInput: f,
		featureLengths: c,
		encoderLengths: d,
		encoderSlots: [l, A],
		bigTemporary: P,
		feedForwardTemporary: F,
		attentionQkv: pe,
		attentionContext: H,
		convolutionPointwise: G,
		convolutionOutput: v,
		projectedOutput: V,
		decoderScratch: l,
		subsampling: _e,
		microbatches: U,
		layerOutputSlots: we
	};
}
function Wh() {
	const e = "fp32", t = Ph, r = 40, a = 3, n = ve([r, 188], "encoder rows"), o = ve([
		n,
		T,
		t
	], "encoder slot bytes"), s = ve([
		n,
		Tt,
		t
	], "encoder big temporary bytes"), i = ve([
		n,
		640,
		t
	], "encoder projected output bytes"), u = x("encoder-slot-0", 0, o, 0), l = x("feature-valid-lengths", pt(u), r * ua, 0), c = gt(l.byteOffset + l.byteLength, wt), d = x("encoder-slot-1", 0, o, 1), h = x("encoder-valid-lengths", pt(d), r * ua, 1), f = gt(h.byteOffset + h.byteLength, wt), p = x("fbank-feature-major", 0, ve([
		r,
		128,
		Ze,
		ga
	], "feature input bytes"), 1), _ = ha(a, $r, Rr, 256 * t), b = ha(a, Br, Zt, 256 * t), w = Math.max(_, b), g = w, y = 0, B = gt(w, wt), k = B + g, O = x("encoder-big-temporary", 0, s, 2), A = x("encoder-feed-forward-temporary", 0, s, 2), P = x("encoder-attention-qkv", 0, o * 3, 2), F = x("encoder-attention-context", o * 3, o, 2), pe = x("encoder-convolution-pointwise", 0, o * 2, 2), H = x("encoder-convolution-output", o * 2, o, 2), G = gt(Math.max(k, s), wt), v = x("encoder-projector-output", 0, i, 1), V = pt(v), ce = x("tdt-decoder-scratch", V, o - V, 1), _e = {
		stage376: x("subsampling-stage-376", y, _, 2),
		stage188: x("subsampling-stage-188", y, b, 2),
		projected376: x("subsampling-projected-376", B, _, 2),
		projected188: x("subsampling-projected-188", B, b, 2)
	}, q = ve([
		188,
		T,
		t
	], "per-batch encoder bytes"), U = [];
	for (let ae = 1; ae <= r; ae++) {
		const ye = ae % a, Te = ye === 0 ? a : ye, nr = ae - Te;
		U.push({
			batchOffset: nr,
			batchSize: Te,
			output: x(`encoder-slot-0-batch-${nr}-size-${Te}`, nr * q, Te * q, 0)
		});
	}
	const we = Array.from({ length: 24 }, (ae, ye) => (ye + 1) % 2);
	if (we.at(-1) !== 0) throw new Error("FP32 projector aliasing requires the fixed even encoder layer count");
	const X = [
		{
			label: "parakeet-encoder-fp32-slot-zero",
			byteLength: c
		},
		{
			label: "parakeet-encoder-fp32-slot-one",
			byteLength: f
		},
		{
			label: "parakeet-encoder-fp32-temporary",
			byteLength: G
		}
	], Be = X.reduce((ae, ye) => ae + ye.byteLength, 0);
	return {
		precision: e,
		batchSize: r,
		rows: n,
		intermediateChannels: Tt,
		subsamplingMicrobatchSize: a,
		byteLength: Be,
		buffers: X,
		featureInput: p,
		featureLengths: l,
		encoderLengths: h,
		encoderSlots: [u, d],
		bigTemporary: O,
		feedForwardTemporary: A,
		attentionQkv: P,
		attentionContext: F,
		convolutionPointwise: pe,
		convolutionOutput: H,
		projectedOutput: v,
		decoderScratch: ce,
		subsampling: _e,
		microbatches: U,
		layerOutputSlots: we
	};
}
var Gh = class pu {
	device;
	subsamplingPreparedWeights;
	subsamplingCommands;
	layerDispatches;
	projectorDispatch;
	allDispatches;
	ownedKernels;
	arena;
	plan;
	batchSize;
	frames = 188;
	transientPaletteParameterPoolBytes;
	transientPaletteParameterPoolUsedSlots;
	transientPaletteMatrixCount;
	transientPaletteExpansionDispatches;
	transientPaletteExpandedBytesPerGraph;
	portableF16GemmLoadEncoding;
	uniformParameterPoolBytes;
	uniformParameterPoolBufferCount;
	uniformParameterPoolUsedSlots;
	destroyed = !1;
	featureInput;
	featureLengths;
	constructor(t, r, a, n, o, s, i, u, l, c, d) {
		this.device = t, this.subsamplingPreparedWeights = n, this.subsamplingCommands = o, this.layerDispatches = s, this.projectorDispatch = i, this.allDispatches = u, this.ownedKernels = l, this.plan = r, this.arena = a, this.featureInput = r.featureInput, this.featureLengths = r.featureLengths, this.batchSize = r.batchSize, this.transientPaletteParameterPoolBytes = c.transientPaletteParameterBytes, this.transientPaletteParameterPoolUsedSlots = c.transientPaletteParameterUsedSlots, this.transientPaletteMatrixCount = au, this.transientPaletteExpansionDispatches = c.transientPaletteDispatchCount, this.transientPaletteExpandedBytesPerGraph = c.transientPaletteExpandedBytes, this.portableF16GemmLoadEncoding = c.portableF16LoadEncoding;
		const h = r.precision === "fp16" ? nu : wh;
		if (this.transientPaletteParameterPoolBytes !== Ad(t.limits.minUniformBufferOffsetAlignment) || this.transientPaletteParameterPoolUsedSlots !== 9 || this.transientPaletteExpansionDispatches !== bh || this.transientPaletteExpandedBytesPerGraph !== h) throw new Error("Transient palette parameter pool inventory changed");
		const f = Uh(t.limits.minUniformBufferOffsetAlignment);
		if (this.uniformParameterPoolBytes = d.reduce((p, _) => p + _.uniformParameterPoolBytes, 0), this.uniformParameterPoolBufferCount = d.length, this.uniformParameterPoolUsedSlots = d.reduce((p, _) => p + _.uniformParameterPoolUsedSlots, 0), this.uniformParameterPoolBytes !== f.byteLength || this.uniformParameterPoolBufferCount !== f.bufferCount || this.uniformParameterPoolUsedSlots !== f.uniqueSlotCount) throw new Error("Encoder uniform parameter pool inventory changed");
	}
	static async create(t, r, a = J) {
		zh(r, a);
		const n = fu(a.precision);
		if (n.batchSize > t.limits.maxComputeWorkgroupsPerDimension) throw new RangeError("Encoder batch exceeds the WebGPU dispatch limit");
		const o = a.precision === "fp16" ? new ko(t, n.byteLength, "parakeet-encoder-arena") : new ko(t, n.buffers), s = [], i = [], u = [];
		try {
			const l = a.precision === "fp16" ? await rs.create(t, o, n.microbatches.length) : await rs.create(t, o, n.microbatches.length, a);
			i.push(l), u.push(l);
			const c = a.precision === "fp16" ? await as.create(t, o, n.microbatches.length) : await as.create(t, o, n.microbatches.length, a);
			i.push(c), u.push(c);
			const d = a.precision === "fp16" ? await ns.create(t, o, n.microbatches.length) : await ns.create(t, o, n.microbatches.length, a);
			i.push(d), u.push(d);
			const h = a.precision === "fp16" ? a.kernelBackend === "subgroups" ? await za.create(t, o) : await za.create(t, o, a) : a.kernelBackend === "subgroups" ? await zo.create(t, o) : await zo.create(t, o, a), f = h instanceof za ? Rh(h) : Bh(h);
			i.push(h);
			const p = a.precision === "fp16" && a.kernelBackend === "subgroups" ? await Ko.create(t, o, 1) : await Ko.create(t, o, 1, a);
			i.push(p), u.push(p);
			const _ = a.precision === "fp16" && a.kernelBackend === "subgroups" ? await Ao.create(t, o, 1) : await Ao.create(t, o, 1, a);
			i.push(_), u.push(_);
			const b = a.precision === "fp16" ? await Co.create(t, o, 1) : await Co.create(t, o, 1, a);
			i.push(b), u.push(b);
			const w = Dh(r, n, l, c, d, f, a), g = w.commands;
			for (const P of w.preparedWeights) s.push(P.preparation);
			for (const P of g) s.push(...P.beforeFinalMaskDispatches, P.finalMaskDispatch, ...P.afterFinalMaskDispatches);
			const y = {
				gemm: f,
				layerNorm: p,
				attention: _,
				conformerConv: b
			}, B = [];
			let k = 0;
			for (let P = 0; P < 24; P++) {
				const F = qh(r, n, y, P, k, a);
				if (F.outputSlot !== n.layerOutputSlots[P]) throw new Error(`Internal encoder slot rotation failed at layer ${P}`);
				k = F.outputSlot, B.push(...F.dispatches), s.push(...F.dispatches);
			}
			const O = n.layerOutputSlots.at(-1) ?? 0;
			if (k !== O) throw new Error("The encoder did not reach its planned final slot");
			const A = f.createDispatch({
				label: "encoder-projector",
				a: n.encoderSlots[k],
				...Ie(r, "encoder_projector.weight", T, 640, a),
				bias: He(r, "encoder_projector.bias", {
					dtype: "float32",
					logicalShape: [640],
					storageShape: [640],
					layout: "output-channel"
				}),
				output: n.projectedOutput,
				rows: n.rows,
				inner: T,
				columns: 640
			});
			return s.push(A), new pu(t, n, o, w.preparedWeights, g, B, A, s, i, f, u);
		} catch (l) {
			for (const c of s.toReversed()) c.destroy();
			for (const c of i.toReversed()) c.destroy();
			throw o.destroy(), l;
		}
	}
	uploadFeatures(t) {
		this.assertAlive();
		const r = 128 * Ze * ga;
		if (t.byteLength <= 0 || t.byteLength > this.featureInput.byteLength || t.byteLength % r !== 0) throw new RangeError(`Expected 1-${this.batchSize} complete feature items, got ${t.byteLength} bytes`);
		this.arena.upload(this.device, this.featureInput, t);
	}
	uploadValidFeatureLengths(t) {
		this.assertAlive();
		const r = ta(t.length), a = new Uint32Array(r.batchSize);
		for (let o = 0; o < t.length; o++) {
			const s = t[o];
			if (s === void 0 || !Number.isSafeInteger(s) || s <= 0 || s > 1501) throw new RangeError(`Feature length ${o} must be in [1, ${Ze}]`);
			a[o] = s;
		}
		const n = hu(t, r.batchSize);
		return this.arena.upload(this.device, this.featureLengths, a), this.arena.upload(this.device, this.plan.encoderLengths, n), n;
	}
	encodeSubsampling(t, r, a) {
		this.assertAlive();
		for (const n of this.subsamplingPreparedWeights) n.preparation.encode(t);
		for (let n = 0; n < a.microbatchCount; n += 1) {
			const o = Math.min((n + 1) * 3, a.batchSize), s = this.subsamplingCommands[o - 1];
			for (const i of s.beforeFinalMaskDispatches) i.encode(t);
			Lh(r, s.batchOffset, s.batchSize) && s.finalMaskDispatch.encode(t);
			for (const i of s.afterFinalMaskDispatches) i.encode(t);
		}
	}
	encodeConformer(t, r) {
		this.assertAlive();
		for (let a = 0; a < 24; a += 1) this.encodeConformerLayer(t, r, a);
	}
	encodeConformerLayer(t, r, a) {
		if (this.assertAlive(), !Number.isSafeInteger(a) || a < 0 || a >= 24) throw new RangeError("Encoder layer index is out of range");
		const n = ou;
		if (this.layerDispatches.length !== 24 * n) throw new Error("Encoder layer boundaries changed");
		const o = a * n, s = o + n;
		for (let i = o; i < s; i += 1) this.layerDispatches[i].encode(t, void 0, r);
	}
	encodeProjector(t, r) {
		this.assertAlive(), this.projectorDispatch.encode(t, void 0, r);
	}
	encode(t, r) {
		const a = ta(r.length), n = this.uploadValidFeatureLengths(r);
		this.encodeSubsampling(t, n, a), this.encodeConformer(t, a), this.encodeProjector(t, a);
	}
	encodeSubmissionChunks(t) {
		const r = ta(t.length), a = this.uploadValidFeatureLengths(t);
		return Ih().map((n) => {
			const o = this.device.createCommandEncoder({ label: n.label });
			switch (n.kind) {
				case "subsampling":
					this.encodeSubsampling(o, a, r);
					break;
				case "conformer-layer":
					this.encodeConformerLayer(o, r, n.layerIndex);
					break;
				case "projector":
					this.encodeProjector(o, r);
					break;
			}
			return o.finish({ label: n.label });
		});
	}
	encodeDiagnosticB1Checkpoints(t, r, a, n = 0) {
		this.assertAlive();
		const o = Fh(this.plan.precision);
		if (!Number.isSafeInteger(n) || n < 0 || n % 4 !== 0) throw new RangeError("Encoder checkpoint destination offset must be a non-negative 4-byte multiple");
		if ((a.usage & GPUBufferUsage.COPY_DST) === 0 || n + o.byteLength > a.size) throw new RangeError("Encoder checkpoint capture does not fit a COPY_DST buffer");
		const s = ta(1), i = this.uploadValidFeatureLengths([r]);
		this.encodeSubsampling(t, i, s), this.copyDiagnosticCheckpoint(t, this.plan.encoderSlots[0], o.checkpoints[0], a, n);
		for (let u = 0; u < 24; u += 1) {
			this.encodeConformerLayer(t, s, u);
			const l = this.plan.layerOutputSlots[u];
			this.copyDiagnosticCheckpoint(t, this.plan.encoderSlots[l], o.checkpoints[u + 1], a, n);
		}
		return this.encodeProjector(t, s), this.copyDiagnosticCheckpoint(t, this.plan.projectedOutput, o.checkpoints.at(-1), a, n), o;
	}
	decoderInput() {
		return this.assertAlive(), {
			encoderProjected: this.plan.projectedOutput,
			encodedLengths: this.plan.encoderLengths,
			batchSize: this.batchSize,
			frames: this.frames
		};
	}
	destroy() {
		if (!this.destroyed) {
			this.destroyed = !0;
			for (const t of this.allDispatches.toReversed()) t.destroy();
			for (const t of this.ownedKernels.toReversed()) t.destroy();
			this.arena.destroy();
		}
	}
	assertAlive() {
		if (this.destroyed) throw new Error("Parakeet encoder graph was destroyed");
	}
	copyDiagnosticCheckpoint(t, r, a, n, o) {
		t.copyBufferToBuffer(this.arena.bufferFor(r), r.byteOffset, n, o + a.byteOffset, a.byteLength);
	}
};
function qh(e, t, r, a, n, o) {
	const s = `encoder.layers.${a}`, i = Mh(t, n), u = i.input, l = i.alternate, c = i.postFeedForward1, d = i.moduleScratch, h = i.outputSlot, f = t.rows, p = i.feedForwardTemporary, _ = Tt, b = [
		hr(e, r.layerNorm, `${s}.norm_feed_forward1`, u, l, f),
		r.gemm.createDispatch({
			label: `${s}-feed-forward1-linear1`,
			a: l,
			...Ie(e, `${s}.feed_forward1.linear1.weight`, T, _, o),
			output: p,
			rows: f,
			inner: T,
			columns: _,
			activation: "silu"
		}),
		r.gemm.createDispatch({
			label: `${s}-feed-forward1-linear2-residual`,
			a: p,
			...Ie(e, `${s}.feed_forward1.linear2.weight`, _, T, o),
			output: l,
			residual: u,
			residualScale: .5,
			rows: f,
			inner: _,
			columns: T
		})
	];
	b.push(hr(e, r.layerNorm, `${s}.norm_self_att`, c, d, f), r.gemm.createDispatch({
		label: `${s}-self-attention-qkv`,
		a: d,
		...Ie(e, `${s}.self_attn.qkv.weight`, T, ss, o),
		output: i.attentionQkv,
		rows: f,
		inner: T,
		columns: ss
	}), r.attention.createDispatch({
		label: `${s}-relative-attention`,
		qkv: i.attentionQkv,
		projectedPositions: He(e, `${s}.self_attn.projected_positions`, {
			dtype: da(o),
			logicalShape: [us, T],
			storageShape: [
				8,
				32,
				us,
				4
			],
			layout: "head-vector-position-vec4"
		}),
		biasU: He(e, `${s}.self_attn.bias_u`, {
			dtype: "float32",
			logicalShape: [8, 128],
			storageShape: [8, 128],
			layout: "head-by-channel"
		}),
		biasV: He(e, `${s}.self_attn.bias_v`, {
			dtype: "float32",
			logicalShape: [8, 128],
			storageShape: [8, 128],
			layout: "head-by-channel"
		}),
		validLengths: t.encoderLengths,
		output: i.attentionContext,
		batchSize: t.batchSize,
		frames: 188
	}), r.gemm.createDispatch({
		label: `${s}-self-attention-output-residual`,
		a: i.attentionContext,
		...Ie(e, `${s}.self_attn.o_proj.weight`, T, T, o),
		output: d,
		residual: c,
		rows: f,
		inner: T,
		columns: T
	})), b.push(hr(e, r.layerNorm, `${s}.norm_conv`, d, c, f), r.gemm.createDispatch({
		label: `${s}-convolution-pointwise1`,
		a: c,
		...Ie(e, `${s}.conv.pointwise_conv1.weight`, T, is, o),
		output: i.convolutionPointwise,
		rows: f,
		inner: T,
		columns: is
	}), r.conformerConv.createDispatch({
		label: `${s}-convolution-glu-depthwise-bn-silu`,
		pointwiseInput: i.convolutionPointwise,
		depthwiseWeights: He(e, `${s}.conv.depthwise_conv.weight`, {
			dtype: da(o),
			logicalShape: [9, T],
			storageShape: [
				9,
				T / 4,
				4
			],
			layout: "kernel-channel-vec4"
		}),
		batchNormScale: la(e, `${s}.conv.norm.scale`),
		batchNormShift: la(e, `${s}.conv.norm.shift`),
		validLengths: t.encoderLengths,
		output: i.convolutionOutput,
		batchSize: t.batchSize,
		frames: 188
	}), r.gemm.createDispatch({
		label: `${s}-convolution-pointwise2-residual`,
		a: i.convolutionOutput,
		...Ie(e, `${s}.conv.pointwise_conv2.weight`, T, T, o),
		output: c,
		residual: d,
		rows: f,
		inner: T,
		columns: T
	})), b.push(hr(e, r.layerNorm, `${s}.norm_feed_forward2`, c, d, f), r.gemm.createDispatch({
		label: `${s}-feed-forward2-linear1`,
		a: d,
		...Ie(e, `${s}.feed_forward2.linear1.weight`, T, _, o),
		output: p,
		rows: f,
		inner: T,
		columns: _,
		activation: "silu"
	}), r.gemm.createDispatch({
		label: `${s}-feed-forward2-linear2-residual`,
		a: p,
		...Ie(e, `${s}.feed_forward2.linear2.weight`, _, T, o),
		output: d,
		residual: c,
		residualScale: .5,
		rows: f,
		inner: _,
		columns: T
	}), hr(e, r.layerNorm, `${s}.norm_out`, d, c, f));
	const w = Ch();
	if (b.length !== w.logicalDispatches) throw new Error(`Internal encoder layer ${a} dispatch structure mismatch`);
	return {
		dispatches: b,
		outputSlot: h
	};
}
function Dh(e, t, r, a, n, o, s) {
	const i = da(s), u = s.precision === "fp16" ? {
		flatten: Sh,
		pointwise3: iu,
		pointwise6: uu
	} : {
		flatten: vh,
		pointwise3: cu,
		pointwise6: du
	}, l = He(e, "encoder.subsampling.layers.0.weight", {
		dtype: i,
		logicalShape: [
			3,
			3,
			256
		],
		storageShape: [
			3,
			3,
			256 / 4,
			4
		],
		layout: "kh-kw-output-channel-vec4"
	}), c = Nt(e, "encoder.subsampling.layers.0.bias", 256), d = He(e, "encoder.subsampling.layers.2.weight", {
		dtype: i,
		logicalShape: [
			3,
			3,
			256
		],
		storageShape: [
			3,
			3,
			256 / 4,
			4
		],
		layout: "kh-kw-channel-vec4"
	}), h = Nt(e, "encoder.subsampling.layers.2.bias", 256), f = Ie(e, "encoder.subsampling.layers.3.weight", 256, 256, s), p = Nt(e, "encoder.subsampling.layers.3.bias", 256), _ = He(e, "encoder.subsampling.layers.5.weight", {
		dtype: i,
		logicalShape: [
			3,
			3,
			256
		],
		storageShape: [
			3,
			3,
			256 / 4,
			4
		],
		layout: "kh-kw-channel-vec4"
	}), b = Nt(e, "encoder.subsampling.layers.5.bias", 256), w = Ie(e, "encoder.subsampling.layers.6.weight", 256, 256, s), g = Nt(e, "encoder.subsampling.layers.6.bias", 256), y = Ie(e, "encoder.subsampling.linear.weight", Ar, T, s), B = Nt(e, "encoder.subsampling.linear.bias", T), k = [], O = [], A = (P) => (O.push(P), P);
	try {
		const P = o.createPreparedPaletteWeight({
			label: "subsampling-flatten-project-shared",
			a: t.subsampling.projected188,
			...y,
			bias: B,
			output: t.microbatches[0].output,
			rows: 188,
			inner: Ar,
			columns: T
		}, u.flatten);
		k.push(P);
		const F = o.createPreparedPaletteWeight({
			label: "subsampling-pointwise3-shared",
			a: t.subsampling.stage376,
			...f,
			bias: p,
			output: t.subsampling.projected376,
			rows: $r * Rr,
			inner: 256,
			columns: 256,
			activation: "relu"
		}, u.pointwise3);
		k.push(F);
		const pe = o.createPreparedPaletteWeight({
			label: "subsampling-pointwise6-shared",
			a: t.subsampling.stage188,
			...w,
			bias: g,
			output: t.subsampling.projected188,
			rows: Br * Zt,
			inner: 256,
			columns: 256,
			activation: "relu"
		}, u.pointwise6);
		return k.push(pe), {
			preparedWeights: k,
			commands: t.microbatches.map((H) => {
				const G = H.batchSize, v = `batch-${H.batchOffset}-size-${H.batchSize}`, V = 128 * Ze * ga, ce = x(`fbank-feature-major-batch-${H.batchOffset}`, t.featureInput.byteOffset + H.batchOffset * V, G * V, t.featureInput.bufferIndex ?? 0), _e = [
					A(r.createDispatch({
						label: `subsampling-fused-conv0-depthwise2-${v}`,
						input: ce,
						conv0Weights: l,
						conv0Bias: c,
						depthwiseWeights: d,
						depthwiseBias: h,
						output: t.subsampling.stage376,
						validLengths: t.featureLengths,
						validLengthBatchOffset: H.batchOffset,
						batchSize: G,
						inputHeight: Ze,
						inputWidth: 128,
						channels: 256
					})),
					A(o.createDispatch({
						label: `subsampling-pointwise3-${v}`,
						a: t.subsampling.stage376,
						...f,
						bias: p,
						output: t.subsampling.projected376,
						rows: G * $r * Rr,
						inner: 256,
						columns: 256,
						activation: "relu",
						preparedPaletteWeight: F
					})),
					A(a.createDispatch({
						label: `subsampling-depthwise5-${v}`,
						input: t.subsampling.projected376,
						weights: _,
						bias: b,
						output: t.subsampling.stage188,
						validLengths: t.featureLengths,
						validLengthBatchOffset: H.batchOffset,
						validLengthSubsamplingSteps: 3,
						batchSize: G,
						inputHeight: $r,
						inputWidth: Rr,
						channels: 256
					})),
					A(o.createDispatch({
						label: `subsampling-pointwise6-${v}`,
						a: t.subsampling.stage188,
						...w,
						bias: g,
						output: t.subsampling.projected188,
						rows: G * Br * Zt,
						inner: 256,
						columns: 256,
						activation: "relu",
						preparedPaletteWeight: pe
					}))
				], q = A(n.createDispatch({
					label: `subsampling-pointwise6-mask-${v}`,
					values: t.subsampling.projected188,
					validLengths: t.featureLengths,
					batchSize: G,
					height: Br,
					width: Zt,
					channels: 256,
					validLengthBatchOffset: H.batchOffset,
					validLengthSubsamplingSteps: 3
				})), U = [A(o.createDispatch({
					label: `subsampling-flatten-project-${v}`,
					a: t.subsampling.projected188,
					...y,
					bias: B,
					output: H.output,
					rows: G * 188,
					inner: Ar,
					columns: T,
					preparedPaletteWeight: P
				}))], we = Nh();
				if (_e.length + U.length !== we.unconditionalPerMicrobatch) throw new Error("Internal subsampling dispatch structure mismatch");
				return {
					batchOffset: H.batchOffset,
					batchSize: G,
					beforeFinalMaskDispatches: _e,
					finalMaskDispatch: q,
					afterFinalMaskDispatches: U
				};
			})
		};
	} catch (P) {
		for (const F of O.toReversed()) F.destroy();
		for (const F of k.toReversed()) F.preparation.destroy();
		throw P;
	}
}
function hr(e, t, r, a, n, o) {
	return t.createDispatch({
		label: r,
		input: a,
		output: n,
		gamma: la(e, `${r}.weight`),
		beta: la(e, `${r}.bias`),
		rows: o,
		channels: T,
		epsilon: $h
	});
}
function Ie(e, t, r, a, n) {
	const o = t.endsWith(".self_attn.o_proj.weight") ? 6 : 5, s = o === 5 ? 32 : 16, i = o === 5 ? 5 : 3, u = ve([r, a], `${t} palette scalar count`) / s;
	if (!Number.isSafeInteger(u)) throw new Error(`${t} is not palette packing aligned`);
	const l = e.tensor(t), c = {
		dtype: "uint32",
		logicalShape: [r, a],
		storageShape: [u, i],
		layout: `k-by-output-row-major-palette${o}-lsb-u32`
	};
	ca(t, l.sourceRecord, c, "source"), ca(t, l.runtimeRecord, c, "runtime");
	const d = t.endsWith(".self_attn.qkv.weight") ? 3 : 1, h = 1 << o;
	return {
		b: l,
		bPalette: He(e, `${t}.palette`, {
			dtype: da(n),
			logicalShape: [d, h],
			storageShape: [d, h],
			layout: "output-group-by-palette-lut"
		}),
		paletteGroupColumns: a / d
	};
}
function la(e, t) {
	return He(e, t, {
		dtype: "float32",
		logicalShape: [T],
		storageShape: [T],
		layout: "channel"
	});
}
function Nt(e, t, r) {
	return He(e, t, {
		dtype: "float32",
		logicalShape: [r],
		storageShape: [r],
		layout: "output-channel"
	});
}
function He(e, t, r) {
	const a = e.tensor(t);
	return ca(t, a.sourceRecord, r, "source"), ca(t, a.runtimeRecord, r, "runtime"), a;
}
function ca(e, t, r, a) {
	const n = ve(r.storageShape, `${e} storage elements`) * (r.dtype === "float16" ? Uint16Array.BYTES_PER_ELEMENT : r.dtype === "float32" ? Float32Array.BYTES_PER_ELEMENT : Uint32Array.BYTES_PER_ELEMENT);
	if (t.dtype !== r.dtype || t.layout !== r.layout || t.byteLength !== n || !ls(t.logicalShape, r.logicalShape) || !ls(t.storageShape, r.storageShape)) throw new Error(`${e} ${a} must be ${r.dtype} ${r.layout}, logical [${r.logicalShape.join(",")}], storage [${r.storageShape.join(",")}]`);
}
function zh(e, t) {
	if (e.precision !== t.precision) throw new Error(`Parakeet ${t.precision} encoder cannot use ${e.precision} model weights`);
	const r = e.manifest.config, a = {
		featureBins: 128,
		encoderLayers: 24,
		encoderHiddenSize: T,
		attentionHeads: 8,
		attentionHeadSize: 128,
		convolutionKernelSize: 9,
		decoderHiddenSize: 640,
		subsamplingFactor: 8
	};
	for (const [o, s] of Object.entries(a)) if (r[o] !== s) throw new Error(`Unsupported Parakeet encoder config ${o}=${String(r[o])}`);
	const n = t.precision === "fp16" ? Ls : Ms;
	if (!(r.encoderWeightFormat === n && r.intermediateSize === Tt)) throw new Error("Unsupported Parakeet fixed encoder package contract");
}
function da(e) {
	return e.precision === "fp16" ? "float16" : "float32";
}
function ha(e, t, r, a) {
	return ve([
		e,
		t,
		r,
		a
	], "activation bytes");
}
function x(e, t, r, a = 0) {
	if (!Number.isSafeInteger(a) || a < 0 || t % wt !== 0 || r <= 0 || r % 4 !== 0) throw new RangeError(`Invalid planned arena slice ${e}`);
	return a === 0 ? {
		label: e,
		byteOffset: t,
		byteLength: r
	} : {
		label: e,
		bufferIndex: a,
		byteOffset: t,
		byteLength: r
	};
}
function pt(e) {
	return gt(e.byteOffset + e.byteLength, wt);
}
function ve(e, t) {
	const r = e.reduce((a, n) => a * n, 1);
	if (!Number.isSafeInteger(r) || r <= 0) throw new RangeError(`${t} exceeds the safe integer range`);
	return r;
}
function Cn(e, t) {
	if (!Number.isSafeInteger(e) || e <= 0) throw new RangeError(`${t} must be a positive integer`);
}
function ls(e, t) {
	return e.length === t.length && e.every((r, a) => r === t[a]);
}
const R = 640, Xe = R * 4, fa = R * 2, jh = 1025, Or = 1024, _u = 1032, N = 256, Qt = 32, _t = N / Qt, mu = Xe / 4, re = Math.floor(mu / N), Nr = mu - re * N, Ur = Math.floor(jh / 4 / N), gu = 5, bu = 32, Hh = bu * 4;
const Vh = 25808, Kh = 29776;
function wu(e) {
	if (!Number.isSafeInteger(e) || e <= 0) throw new RangeError("TDT decoder batchSize must be a positive integer");
	return {
		workgroupCount: Math.ceil(e / 2),
		predictorScratchByteLength: e * gu * R * 4
	};
}
var Yh = class {
	label;
	device;
	pipeline;
	bindGroup;
	uniformBuffer;
	batchCapacity;
	destroyed = !1;
	activeBatchSize;
	constructor(e, t, r, a, n, o) {
		this.label = e, this.device = t, this.pipeline = r, this.bindGroup = a, this.uniformBuffer = n, this.batchCapacity = o, this.activeBatchSize = o;
	}
	encode(e, t, r = this.batchCapacity) {
		if (this.destroyed) throw new Error(`${this.label} was destroyed`);
		if (!Number.isSafeInteger(r) || r <= 0 || r > this.batchCapacity) throw new RangeError(`${this.label} active batch must be in [1, ${this.batchCapacity}]`);
		r !== this.activeBatchSize && (this.device.queue.writeBuffer(this.uniformBuffer, 0, new Uint32Array([r])), this.activeBatchSize = r);
		const a = e.beginComputePass(t === void 0 ? { label: this.label } : {
			label: this.label,
			timestampWrites: t
		});
		a.setPipeline(this.pipeline), a.setBindGroup(0, this.bindGroup), a.dispatchWorkgroups(wu(r).workgroupCount, 1, 1), a.end();
	}
	destroy() {
		this.destroyed || (this.destroyed = !0, this.uniformBuffer.destroy());
	}
}, Xh = class yu {
	device;
	arena;
	decoderWeights;
	pipeline;
	layout;
	weights;
	executionProfile;
	constructor(t, r, a, n, o, s, i) {
		this.device = t, this.arena = r, this.decoderWeights = a, this.pipeline = n, this.layout = o, this.weights = s, this.executionProfile = i;
	}
	static async create(t, r, a, n = J) {
		if (t.limits.maxComputeInvocationsPerWorkgroup < N) throw new Error(`TDT decoder requires ${N} workgroup lanes`);
		const o = n.kernelBackend === "portable" ? Kh : Vh;
		if (t.limits.maxComputeWorkgroupStorageSize < o) throw new Error(`TDT decoder requires ${o} bytes of workgroup storage`);
		if (n.kernelBackend === "subgroups" && !t.features.has("subgroups")) throw new Error("TDT decoder requires WebGPU subgroups");
		if (n.precision === "fp16" && !t.features.has("shader-f16")) throw new Error("TDT decoder requires WebGPU shader-f16");
		if (a.precision !== n.precision) throw new Error(`TDT decoder ${n.precision} profile cannot use ${a.precision} decoder weights`);
		const s = Zh(a, n), i = n.kernelBackend === "portable" ? n.precision === "fp16" ? "parakeet-persistent-tdt-decoder-portable" : "parakeet-persistent-tdt-decoder-fp32-portable" : n.precision === "fp16" ? "parakeet-persistent-tdt-decoder" : "parakeet-persistent-tdt-decoder-fp32", u = t.createBindGroupLayout({
			label: "parakeet-tdt-decoder-bindings",
			entries: [
				{
					binding: 0,
					visibility: GPUShaderStage.COMPUTE,
					buffer: { type: "read-only-storage" }
				},
				{
					binding: 1,
					visibility: GPUShaderStage.COMPUTE,
					buffer: { type: "storage" }
				},
				{
					binding: 2,
					visibility: GPUShaderStage.COMPUTE,
					buffer: { type: "uniform" }
				},
				{
					binding: 3,
					visibility: GPUShaderStage.COMPUTE,
					buffer: { type: "read-only-storage" }
				}
			]
		}), l = t.createShaderModule({
			label: i,
			code: bf(n, a.manifest.config.blankTokenId)
		}), c = (await l.getCompilationInfo()).messages.filter((h) => h.type === "error");
		if (c.length > 0) throw new Error(`TDT decoder WGSL failed: ${c.map((h) => h.message).join("; ")}`);
		const d = await t.createComputePipelineAsync({
			label: i,
			layout: t.createPipelineLayout({ bindGroupLayouts: [u] }),
			compute: {
				module: l,
				entryPoint: "main"
			}
		});
		return new yu(t, r, s.buffer, d, u, s.offsets, n);
	}
	createDispatch(t) {
		Jh(t, this.executionProfile);
		const r = new Uint32Array(bu);
		r[0] = t.batchSize, r[1] = t.frames, r[2] = t.maxTokens, r[3] = Le(t.encoderProjected), r[4] = Le(t.encodedLengths), r[5] = Le(t.state), r[6] = Le(t.tokens), r[7] = Le(t.tokenFrames), r[8] = Le(t.tokenDurations), r[9] = Le(t.metadata), r[10] = Le(t.metadata) + t.batchSize, r[11] = this.weights.embedding, r[12] = this.weights.lstm0, r[13] = this.weights.lstmBias0, r[14] = this.weights.lstm1, r[15] = this.weights.lstmBias1, r[16] = this.weights.decoderProjector, r[17] = this.weights.decoderProjectorBias, r[18] = this.weights.head, r[19] = this.weights.headBias, r[20] = Le(t.predictorScratch), r[21] = Le(t.decodeStarts), r[22] = Le(t.decodeEnds), r[23] = Le(t.flushFinals);
		const a = t.label ?? "parakeet-persistent-tdt-decode", n = this.device.createBuffer({
			label: `${a}-params`,
			size: Hh,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
		});
		this.device.queue.writeBuffer(n, 0, r);
		const o = Qh(this.arena, t), s = this.device.createBindGroup({
			label: `${a}-bindings`,
			layout: this.layout,
			entries: [
				{
					binding: 0,
					resource: {
						buffer: this.decoderWeights,
						offset: 0,
						size: this.decoderWeights.size
					}
				},
				{
					binding: 1,
					resource: {
						buffer: o.buffer,
						offset: 0,
						size: o.byteLength
					}
				},
				{
					binding: 2,
					resource: { buffer: n }
				},
				{
					binding: 3,
					resource: {
						buffer: this.decoderWeights,
						offset: 0,
						size: this.decoderWeights.size
					}
				}
			]
		});
		return new Yh(a, this.device, this.pipeline, s, n, t.batchSize);
	}
};
function Zh(e, t) {
	const r = t.precision === "fp16" ? "float16" : "float32", { vocabularySize: a, jointStorageOutputSize: n } = e.manifest.config, o = tt(e.tensor("decoder.embedding.weight"), r, [a, R], "token-by-channel-row-major"), s = tt(e.tensor("decoder.lstm.weight_l0"), r, [fa, Xe], "input-hidden-k-by-ifgo-row-major-vec4"), i = tt(e.tensor("decoder.lstm.weight_l1"), r, [fa, Xe], "input-hidden-k-by-ifgo-row-major-vec4"), u = tt(e.tensor("decoder.decoder_projector.weight"), r, [R, R], "k-by-output-row-major-vec4"), l = tt(e.tensor("joint.head.weight"), r, [R, n], "k-by-output-row-major-vec4"), c = {
		embedding: o,
		lstm0: s,
		lstmBias0: tt(e.tensor("decoder.lstm.bias_l0"), "float32", [Xe], "ifgo-gates"),
		lstm1: i,
		lstmBias1: tt(e.tensor("decoder.lstm.bias_l1"), "float32", [Xe], "ifgo-gates"),
		decoderProjector: u,
		decoderProjectorBias: tt(e.tensor("decoder.decoder_projector.bias"), "float32", [R], "output-channel"),
		head: l,
		headBias: tt(e.tensor("joint.head.bias"), "float32", [n], "output-channel-padded-vec4")
	}, d = o.buffer;
	for (const h of Object.values(c)) if (h.sourceRecord.shard !== "decoder.bin" || h.runtimeRecord.bufferId !== "source-shard-decoder.bin" || h.buffer !== d) throw new Error("Persistent TDT decoder requires one resident decoder source shard");
	return {
		buffer: d,
		offsets: Object.fromEntries(Object.entries(c).map(([h, f]) => [h, f.runtimeRecord.byteOffset / 4]))
	};
}
function tt(e, t, r, a) {
	const n = e.sourceRecord, o = e.runtimeRecord;
	if (n.dtype !== t || n.storageShape.join(",") !== r.join(",") || n.layout !== a || o.dtype !== t || o.storageShape.join(",") !== r.join(",") || o.layout !== a || o.byteLength !== n.byteLength || o.byteOffset % 4 !== 0) throw new Error(`Unexpected decoder tensor ${n.layout} [${n.storageShape.join(",")}]`);
	return e;
}
function Qh(e, t) {
	const r = [
		t.encoderProjected,
		t.encodedLengths,
		t.decodeStarts,
		t.decodeEnds,
		t.flushFinals,
		t.state,
		t.predictorScratch,
		t.tokens,
		t.tokenFrames,
		t.tokenDurations,
		t.metadata
	], a = e.bufferFor(r[0]);
	for (const n of r.slice(1)) if (e.bufferFor(n) !== a) throw new Error("TDT decoder slices must share one physical arena buffer");
	return {
		buffer: a,
		byteLength: e.bufferByteLengthFor(r[0])
	};
}
function Jh(e, t) {
	for (const [a, n] of [
		["batchSize", e.batchSize],
		["frames", e.frames],
		["maxTokens", e.maxTokens]
	]) if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError(`Invalid TDT decoder ${a}`);
	Ge(e.encoderProjected, e.batchSize * e.frames * R * (t.precision === "fp16" ? 2 : 4)), Ge(e.encodedLengths, e.batchSize * 4), Ge(e.decodeStarts, e.batchSize * 4), Ge(e.decodeEnds, e.batchSize * 4), Ge(e.flushFinals, e.batchSize * 4), Ge(e.state, e.batchSize * 4 * R * 4), Ge(e.predictorScratch, wu(e.batchSize).predictorScratchByteLength);
	const r = e.batchSize * e.maxTokens * 4;
	Ge(e.tokens, r), Ge(e.tokenFrames, r), Ge(e.tokenDurations, r), Ge(e.metadata, e.batchSize * 2 * 4);
}
function Ge(e, t) {
	if (e.byteLength < t) throw new RangeError(`${e.label} is too small for TDT decoding`);
}
function Le(e) {
	if (e.byteOffset % 4 !== 0) throw new RangeError(`${e.label} is not word aligned`);
	return e.byteOffset / 4;
}
function ef(e, t) {
	const r = Array.from({ length: re }, (a, n) => `      var ${e}${n} = vec4<f16>(read_weight_f32x4(${t}, (lane + ${n * N}u) * 4u));
      var ${e}${n}_odd = vec4<f16>(0.0);`);
	return r.push(`      var ${e}${re} = vec4<f16>(0.0);
      var ${e}${re}_odd = vec4<f16>(0.0);
      if (lane < ${Nr}u) {
        ${e}${re} = vec4<f16>(
          read_weight_f32x4(
            ${t},
            (lane + ${re * N}u) * 4u
          )
        );
      }`), r.join(`
`);
}
function tf(e, t) {
	const r = Array.from({ length: re }, (a, n) => `      var ${e}${n} = read_weight_f32x4(${t}, (lane + ${n * N}u) * 4u);
      var ${e}${n}_odd = vec4<f32>(0.0);`);
	return r.push(`      var ${e}${re} = vec4<f32>(0.0);
      var ${e}${re}_odd = vec4<f32>(0.0);
      if (lane < ${Nr}u) {
        ${e}${re} = read_weight_f32x4(
          ${t},
          (lane + ${re * N}u) * 4u
        );
      }`), r.join(`
`);
}
function rf(e, t, r, a, n) {
	const o = Array.from({ length: re }, (s, i) => `        ${e}${i}${n} = fma(vec4<f16>(f16(${r})), read_weight_vec4_f16(${t}, ${a} * ${Xe}u + (lane + ${i * N}u) * 4u), ${e}${i}${n});`);
	return o.push(`        if (lane < ${Nr}u) {
          ${e}${re}${n} = fma(
            vec4<f16>(f16(${r})),
            read_weight_vec4_f16(
              ${t},
              ${a} * ${Xe}u +
                (lane + ${re * N}u) * 4u
            ),
            ${e}${re}${n}
          );
        }`), o.join(`
`);
}
function af(e, t, r, a, n) {
	const o = Array.from({ length: re }, (s, i) => `        ${e}${i}${n} = fma(vec4<f32>(${r}), read_weight_vec4(${t}, ${a} * ${Xe}u + (lane + ${i * N}u) * 4u), ${e}${i}${n});`);
	return o.push(`        if (lane < ${Nr}u) {
          ${e}${re}${n} = fma(
            vec4<f32>(${r}),
            read_weight_vec4(
              ${t},
              ${a} * ${Xe}u +
                (lane + ${re * N}u) * 4u
            ),
            ${e}${re}${n}
          );
        }`), o.join(`
`);
}
function cs(e) {
	const t = [];
	for (let r = 0; r < re; r += 1) for (let a = 0; a < 4; a += 1) t.push(`      gate_values[(lane + ${r * N}u) * 4u + ${a}u] = f32((${e}${r} + ${e}${r}_odd)[${a}u]);`);
	t.push(`      if (lane < ${Nr}u) {`);
	for (let r = 0; r < 4; r += 1) t.push(`        gate_values[(lane + ${re * N}u) * 4u + ${r}u] = f32((${e}${re} + ${e}${re}_odd)[${r}u]);`);
	return t.push("      }"), t.join(`
`);
}
function nf(e) {
	return {
		blank: e,
		vectorsPerLane: e / (N * 4),
		storageOutputs: e + 8
	};
}
function of(e) {
	return Array.from({ length: e.vectorsPerLane }, (t, r) => `  let head_bias${r} = vec4<f16>(read_weight_f32x4(
    params.head_bias_offset,
    (lane + ${r * N}u) * 4u
  ));
  var head_a${r} = head_bias${r};
  var head_b${r} = head_bias${r};`).join(`
`);
}
function sf() {
	return Array.from({ length: Ur }, (e, t) => t).map((e) => `    let head_bias${e} = read_weight_f32x4(
      params.head_bias_offset,
      (lane + ${e * N}u) * 4u
    );
    var head_a${e} = head_bias${e};
    var head_b${e} = head_bias${e};`).join(`
`);
}
function uf(e) {
	return Array.from({ length: e.vectorsPerLane }, (t, r) => `      let head_weight${r} = read_weight_vec4_f16(
        params.head_offset,
        k * ${e.storageOutputs}u +
          (lane + ${r * N}u) * 4u
      );
      if (!skip_a) {
        head_a${r} = fma(
          vec4<f16>(f16(input_a)),
          head_weight${r},
          head_a${r}
        );
      }
      if (!skip_b) {
        head_b${r} = fma(
          vec4<f16>(f16(input_b)),
          head_weight${r},
          head_b${r}
        );
      }`).join(`
`);
}
function lf() {
	return Array.from({ length: Ur }, (e, t) => t).map((e) => `        let head_weight${e} = read_weight_vec4(
          params.head_offset,
          k * ${_u}u +
            (lane + ${e * N}u) * 4u
        );
        if (!skip_a) {
          head_a${e} = fma(
            vec4<f32>(input_a),
            head_weight${e},
            head_a${e}
          );
        }
        if (!skip_b) {
          head_b${e} = fma(
            vec4<f32>(input_b),
            head_weight${e},
            head_b${e}
          );
        }`).join(`
`);
}
function cf(e, t) {
	const r = [];
	for (let a = 0; a < t.vectorsPerLane; a += 1) for (let n = 0; n < 4; n += 1) r.push(`  {
    let output = (lane + ${a * N}u) * 4u + ${n}u;
    let score = sanitize_score(f32(head_${e}${a}[${n}u]));
    if (choose_better(
      local_token_value_${e},
      local_token_id_${e},
      score,
      output
    )) {
      local_token_value_${e} = score;
      local_token_id_${e} = output;
    }
  }`);
	return r.join(`
`);
}
function ds(e, t) {
	const r = e === "a" ? 0 : 1;
	return `
  var local_token_value_${e} = -3.402823466e+38;
  var local_token_id_${e} = 0xffffffffu;
  var local_duration_value_${e} = -3.402823466e+38;
  var local_duration_id_${e} = 0xffffffffu;
${cf(e, t)}
  if (lane == 0u) {
    let blank_score = sanitize_score(f32(tail_${e}[0u]));
    if (choose_better(
      local_token_value_${e},
      local_token_id_${e},
      blank_score,
      ${t.blank}u
    )) {
      local_token_value_${e} = blank_score;
      local_token_id_${e} = ${t.blank}u;
    }
    for (var component = 1u; component < 4u; component += 1u) {
      let duration = component - 1u;
      let score = sanitize_score(f32(tail_${e}[component]));
      if (choose_better(
        local_duration_value_${e},
        local_duration_id_${e},
        score,
        duration
      )) {
        local_duration_value_${e} = score;
        local_duration_id_${e} = duration;
      }
    }
  } else if (lane == 1u) {
    for (var component = 0u; component < 2u; component += 1u) {
      let duration = component + 3u;
      let score = sanitize_score(f32(tail_${e}[component]));
      if (choose_better(
        local_duration_value_${e},
        local_duration_id_${e},
        score,
        duration
      )) {
        local_duration_value_${e} = score;
        local_duration_id_${e} = duration;
      }
    }
  }
  reduce_joint_result(
    ${r}u,
    lane,
    subgroup_lane,
    subgroup_slot,
    local_token_value_${e},
    local_token_id_${e},
    local_duration_value_${e},
    local_duration_id_${e}
  );`;
}
function hs(e) {
	const t = [];
	for (let r = 0; r < Ur; r += 1) for (let a = 0; a < 4; a += 1) t.push(`    {
      let output = (lane + ${r * N}u) * 4u + ${a}u;
      let score = sanitize_score(f32(head_${e}${r}[${a}u]));
      if (choose_better(
        local_token_value_${e},
        local_token_id_${e},
        score,
        output
      )) {
        local_token_value_${e} = score;
        local_token_id_${e} = output;
      }
    }`);
	return t.join(`
`);
}
function df() {
	return `  {
    // V2's complete 1024-token block and joint tail share one increasing-K pass.
${sf()}
    var zero_skip_safe_a = true;
    var zero_skip_safe_b = true;
    for (var k = 0u; k < ${R}u; k += 1u) {
      let input_a = joint_input_a[k];
      let input_b = joint_input_b[k];
      let input_a_bits = bitcast<u32>(input_a);
      let input_b_bits = bitcast<u32>(input_b);
      let input_a_is_nan =
        (input_a_bits & 0x7fffffffu) > 0x7f800000u;
      let input_b_is_nan =
        (input_b_bits & 0x7fffffffu) > 0x7f800000u;
      let exceptional_a =
        input_a_bits == 0x80000000u || input_a_is_nan;
      let exceptional_b =
        input_b_bits == 0x80000000u || input_b_is_nan;
      zero_skip_safe_a = zero_skip_safe_a && !exceptional_a;
      zero_skip_safe_b = zero_skip_safe_b && !exceptional_b;
      let skip_a = zero_skip_safe_a && input_a_bits == 0u;
      let skip_b = zero_skip_safe_b && input_b_bits == 0u;
      // These shared inputs make the outer branch workgroup-uniform for each k.
      if (!skip_a || !skip_b) {
${lf()}
        if (lane < 2u) {
          let tail_weight = read_weight_vec4(
            params.head_offset,
            k * ${_u}u +
              (lane + ${Ur * N}u) * 4u
          );
          if (!skip_a) {
            tail_a = fma(vec4<f32>(input_a), tail_weight, tail_a);
          }
          if (!skip_b) {
            tail_b = fma(vec4<f32>(input_b), tail_weight, tail_b);
          }
        }
      }
    }
${hs("a")}
${hs("b")}
  }`;
}
function fs(e) {
	return `  if (lane == 0u) {
    let blank_score = sanitize_score(f32(tail_${e}[0u]));
    if (choose_better(
      local_token_value_${e},
      local_token_id_${e},
      blank_score,
      ${Or}u
    )) {
      local_token_value_${e} = blank_score;
      local_token_id_${e} = ${Or}u;
    }
    for (var component = 1u; component < 4u; component += 1u) {
      let duration = component - 1u;
      let score = sanitize_score(f32(tail_${e}[component]));
      if (choose_better(
        local_duration_value_${e},
        local_duration_id_${e},
        score,
        duration
      )) {
        local_duration_value_${e} = score;
        local_duration_id_${e} = duration;
      }
    }
  } else if (lane == 1u) {
    for (var component = 0u; component < 2u; component += 1u) {
      let duration = component + 3u;
      let score = sanitize_score(f32(tail_${e}[component]));
      if (choose_better(
        local_duration_value_${e},
        local_duration_id_${e},
        score,
        duration
      )) {
        local_duration_value_${e} = score;
        local_duration_id_${e} = duration;
      }
    }
  }
  reduce_joint_result(
    ${e === "a" ? 0 : 1}u,
    lane,
    subgroup_lane,
    subgroup_slot,
    local_token_value_${e},
    local_token_id_${e},
    local_duration_value_${e},
    local_duration_id_${e}
  );`;
}
function hf(e) {
	return `${of(e)}
  var tail_a = vec4<f16>(-65504.0);
  var tail_b = vec4<f16>(-65504.0);
  if (lane < 2u) {
    let tail_bias = vec4<f16>(
      read_weight_f32x4(
        params.head_bias_offset,
        (lane + ${e.vectorsPerLane * N}u) * 4u
      )
    );
    tail_a = tail_bias;
    tail_b = tail_bias;
  }
  var zero_skip_safe_a = true;
  var zero_skip_safe_b = true;
  for (var k = 0u; k < ${R}u; k += 1u) {
    let input_a = joint_input_a[k];
    let input_b = joint_input_b[k];
    let input_a_bits = bitcast<u32>(input_a);
    let input_b_bits = bitcast<u32>(input_b);
    let input_a_is_nan =
      (input_a_bits & 0x7fffffffu) > 0x7f800000u;
    let input_b_is_nan =
      (input_b_bits & 0x7fffffffu) > 0x7f800000u;
    let exceptional_a =
      input_a_bits == 0x80000000u || input_a_is_nan;
    let exceptional_b =
      input_b_bits == 0x80000000u || input_b_is_nan;
    zero_skip_safe_a = zero_skip_safe_a && !exceptional_a;
    zero_skip_safe_b = zero_skip_safe_b && !exceptional_b;
    let skip_a = zero_skip_safe_a && input_a_bits == 0u;
    let skip_b = zero_skip_safe_b && input_b_bits == 0u;
    // These shared inputs make the outer branch workgroup-uniform for each k.
    if (!skip_a || !skip_b) {
${uf(e)}
      if (lane < 2u) {
        let tail_weight = read_weight_vec4_f16(
          params.head_offset,
          k * ${e.storageOutputs}u +
            (lane + ${e.vectorsPerLane * N}u) * 4u
        );
        if (!skip_a) {
          tail_a = fma(vec4<f16>(f16(input_a)), tail_weight, tail_a);
        }
        if (!skip_b) {
          tail_b = fma(vec4<f16>(f16(input_b)), tail_weight, tail_b);
        }
      }
    }
  }

${ds("a", e)}
${ds("b", e)}`;
}
function ff() {
	return `  var local_token_value_a = -3.402823466e+38;
  var local_token_id_a = 0xffffffffu;
  var local_duration_value_a = -3.402823466e+38;
  var local_duration_id_a = 0xffffffffu;
  var local_token_value_b = -3.402823466e+38;
  var local_token_id_b = 0xffffffffu;
  var local_duration_value_b = -3.402823466e+38;
  var local_duration_id_b = 0xffffffffu;

  var tail_a = vec4<f32>(-3.402823466e+38);
  var tail_b = vec4<f32>(-3.402823466e+38);
  if (lane < 2u) {
    let tail_bias = vec4<f32>(
      read_weight_f32x4(
        params.head_bias_offset,
        (lane + ${Ur * N}u) * 4u
      )
    );
    tail_a = tail_bias;
    tail_b = tail_bias;
  }
${df()}
${fs("a")}
${fs("b")}`;
}
function pf() {
	return `fn read_weight_f16(base_word: u32, element: u32) -> f32 {
  let pair = weight_pairs[base_word + element / 2u];
  return f32(select(pair.x, pair.y, (element & 1u) != 0u));
}

fn read_weight_vec4(base_word: u32, element: u32) -> vec4<f32> {
  let first = weight_pairs[base_word + element / 2u];
  let second = weight_pairs[base_word + element / 2u + 1u];
  return vec4<f32>(vec2<f32>(first), vec2<f32>(second));
}

fn read_weight_vec4_f16(base_word: u32, element: u32) -> vec4<f16> {
  let first = weight_pairs[base_word + element / 2u];
  let second = weight_pairs[base_word + element / 2u + 1u];
  return vec4<f16>(first, second);
}

fn read_weight_f32(base_word: u32, element: u32) -> f32 {
  return bitcast<f32>(weights[base_word + element]);
}

fn read_weight_f32x4(base_word: u32, element: u32) -> vec4<f32> {
  return vec4<f32>(
    read_weight_f32(base_word, element),
    read_weight_f32(base_word, element + 1u),
    read_weight_f32(base_word, element + 2u),
    read_weight_f32(base_word, element + 3u)
  );
}`;
}
function _f() {
	return `fn read_weight_f32(base_word: u32, element: u32) -> f32 {
  return bitcast<f32>(weights[base_word + element]);
}

fn read_weight_vec4(base_word: u32, element: u32) -> vec4<f32> {
  return weight_vectors[(base_word + element) / 4u];
}

fn read_weight_f32x4(base_word: u32, element: u32) -> vec4<f32> {
  return read_weight_vec4(base_word, element);
}`;
}
function mf() {
	return `fn read_arena_f16(base_word: u32, element: u32) -> f32 {
  let pair = unpack2x16float(arena[base_word + element / 2u]);
  return select(pair.x, pair.y, (element & 1u) != 0u);
}

fn read_arena_vec4(base_word: u32, element: u32) -> vec4<f32> {
  let first = unpack2x16float(arena[base_word + element / 2u]);
  let second = unpack2x16float(arena[base_word + element / 2u + 1u]);
  return vec4<f32>(first, second);
}`;
}
function gf() {
	return `fn read_arena_f32(base_word: u32, element: u32) -> f32 {
  return bitcast<f32>(arena[base_word + element]);
}

fn read_arena_vec4(base_word: u32, element: u32) -> vec4<f32> {
  return vec4<f32>(
    read_arena_f32(base_word, element),
    read_arena_f32(base_word, element + 1u),
    read_arena_f32(base_word, element + 2u),
    read_arena_f32(base_word, element + 3u)
  );
}`;
}
function bf(e = J, t = Or) {
	if (t !== Or && e.precision !== "fp16") throw new Error("Pianissimo SV requires FP16");
	const r = wf(e.precision, t);
	return e.kernelBackend === "portable" ? yf(r) : r;
}
function wf(e, t = Or) {
	const r = e === "fp16" ? "enable f16;" : "", a = e === "fp16" ? "@group(0) @binding(3) var<storage, read> weight_pairs: array<vec2<f16>>;" : "@group(0) @binding(3) var<storage, read> weight_vectors: array<vec4<f32>>;", n = e === "fp16" ? pf() : _f(), o = e === "fp16" ? mf() : gf(), s = e === "fp16" ? ef : tf, i = e === "fp16" ? rf : af, u = e === "fp16" ? hf(nf(t)) : ff(), l = e === "fp16" ? "read_weight_f16" : "read_weight_f32";
	return `
enable subgroups;
${r}

struct Params {
  batch_size: u32,
  frames: u32,
  max_tokens: u32,
  encoder_offset: u32,
  lengths_offset: u32,
  state_offset: u32,
  tokens_offset: u32,
  token_frames_offset: u32,
  token_durations_offset: u32,
  counts_offset: u32,
  status_offset: u32,
  embedding_offset: u32,
  lstm0_offset: u32,
  lstm_bias0_offset: u32,
  lstm1_offset: u32,
  lstm_bias1_offset: u32,
  decoder_projector_offset: u32,
  decoder_projector_bias_offset: u32,
  head_offset: u32,
  head_bias_offset: u32,
  predictor_scratch_offset: u32,
  decode_starts_offset: u32,
  decode_ends_offset: u32,
  flush_finals_offset: u32,
  _pad3: u32,
  _pad4: u32,
  _pad5: u32,
  _pad6: u32,
  _pad7: u32,
  _pad8: u32,
  _pad9: u32,
  _pad10: u32,
};

@group(0) @binding(0) var<storage, read> weights: array<u32>;
@group(0) @binding(1) var<storage, read_write> arena: array<u32>;
@group(0) @binding(2) var<uniform> params: Params;
${a}

var<workgroup> candidate_h0: array<f32, ${R}>;
var<workgroup> candidate_c0: array<f32, ${R}>;
var<workgroup> candidate_h1: array<f32, ${R}>;
var<workgroup> candidate_c1: array<f32, ${R}>;
var<workgroup> gate_values: array<f32, ${Xe}>;
var<workgroup> joint_input_a: array<f32, ${R}>;
var<workgroup> joint_input_b: array<f32, ${R}>;
var<workgroup> token_values: array<f32, ${_t}>;
var<workgroup> token_ids: array<u32, ${_t}>;
var<workgroup> duration_values: array<f32, ${_t}>;
var<workgroup> duration_ids: array<u32, ${_t}>;
var<workgroup> decode_time_a: u32;
var<workgroup> decode_time_b: u32;
var<workgroup> output_count_a: u32;
var<workgroup> output_count_b: u32;
var<workgroup> decode_status_a: u32;
var<workgroup> decode_status_b: u32;
var<workgroup> best_token_a: u32;
var<workgroup> best_token_b: u32;
var<workgroup> best_duration_a: u32;
var<workgroup> best_duration_b: u32;
var<workgroup> encoded_length_a: u32;
var<workgroup> encoded_length_b: u32;
var<workgroup> symbols_at_time_a: u32;
var<workgroup> symbols_at_time_b: u32;
var<workgroup> emitted_nonblank_a: u32;
var<workgroup> emitted_nonblank_b: u32;
var<workgroup> flush_blanks_a: u32;
var<workgroup> flush_blanks_b: u32;
var<workgroup> flush_time_a: u32;
var<workgroup> flush_time_b: u32;

${n}

${o}

fn state_index(sequence: u32, slot: u32, channel: u32) -> u32 {
  return params.state_offset +
    sequence * ${4 * R}u +
    slot * ${R}u +
    channel;
}

fn predictor_scratch_index(sequence: u32, slot: u32, channel: u32) -> u32 {
  return params.predictor_scratch_offset +
    sequence * ${gu * R}u +
    slot * ${R}u +
    channel;
}

fn read_state(sequence: u32, slot: u32, channel: u32) -> f32 {
  return bitcast<f32>(arena[state_index(sequence, slot, channel)]);
}

fn read_state_vec4(sequence: u32, slot: u32, channel: u32) -> vec4<f32> {
  return vec4<f32>(
    read_state(sequence, slot, channel),
    read_state(sequence, slot, channel + 1u),
    read_state(sequence, slot, channel + 2u),
    read_state(sequence, slot, channel + 3u)
  );
}

fn read_predictor_scratch_vec4(
  sequence: u32,
  slot: u32,
  channel: u32,
) -> vec4<f32> {
  return vec4<f32>(
    bitcast<f32>(arena[predictor_scratch_index(sequence, slot, channel)]),
    bitcast<f32>(arena[predictor_scratch_index(sequence, slot, channel + 1u)]),
    bitcast<f32>(arena[predictor_scratch_index(sequence, slot, channel + 2u)]),
    bitcast<f32>(arena[predictor_scratch_index(sequence, slot, channel + 3u)])
  );
}

fn sigmoid(value: f32) -> f32 {
  return 1.0 / (1.0 + exp(-clamp(value, -20.0, 20.0)));
}

fn sigmoid_vec4(value: vec4<f32>) -> vec4<f32> {
  return vec4<f32>(1.0) /
    (vec4<f32>(1.0) + exp(-clamp(value, vec4<f32>(-20.0), vec4<f32>(20.0))));
}

fn stable_tanh(value: f32) -> f32 {
  // Metal's fast tanh can produce NaN for large finite cell states instead of
  // saturating. At +/-10 the correctly rounded f32 result is already +/-1.
  return tanh(clamp(value, -10.0, 10.0));
}

fn stable_tanh_vec4(value: vec4<f32>) -> vec4<f32> {
  return tanh(clamp(value, vec4<f32>(-10.0), vec4<f32>(10.0)));
}

fn read_gate_vec4(element: u32) -> vec4<f32> {
  return vec4<f32>(
    gate_values[element],
    gate_values[element + 1u],
    gate_values[element + 2u],
    gate_values[element + 3u]
  );
}

fn sanitize_score(value: f32) -> f32 {
  return select(value, -3.402823466e+38, value != value);
}

fn prepare_predictor(
  sequence: u32,
  token: u32,
  initial: bool,
  lane: u32,
) {
  {
${s("layer0_gate", "params.lstm_bias0_offset")}
    // SOS has exact zero x/h. Its layer-0 matrix product is therefore zero.
    if (!initial) {
      for (var k = 0u; k < ${fa}u; k += 2u) {
        var input_even = 0.0;
        if (k < ${R}u) {
          input_even = ${l}(
            params.embedding_offset,
            token * ${R}u + k
          );
        } else {
          input_even = read_state(sequence, 0u, k - ${R}u);
        }
        let odd_k = k + 1u;
        var input_odd = 0.0;
        if (odd_k < ${R}u) {
          input_odd = ${l}(
            params.embedding_offset,
            token * ${R}u + odd_k
          );
        } else {
          input_odd = read_state(sequence, 0u, odd_k - ${R}u);
        }
${i("layer0_gate", "params.lstm0_offset", "input_even", "k", "")}
${i("layer0_gate", "params.lstm0_offset", "input_odd", "odd_k", "_odd")}
      }
    }
${cs("layer0_gate")}
  }
  workgroupBarrier();

  if (lane < ${R / 4}u) {
    let channel = lane * 4u;
    let input_gate = sigmoid_vec4(read_gate_vec4(channel));
    let forget_gate = sigmoid_vec4(read_gate_vec4(${R}u + channel));
    let cell_gate = stable_tanh_vec4(
      read_gate_vec4(${R * 2}u + channel)
    );
    let output_gate = sigmoid_vec4(
      read_gate_vec4(${R * 3}u + channel)
    );
    let cell = fma(
      forget_gate,
      read_state_vec4(sequence, 1u, channel),
      input_gate * cell_gate
    );
    let hidden = output_gate * stable_tanh_vec4(cell);
    let stable_cell = cell;
    let stable_hidden = hidden;
    candidate_c0[channel] = stable_cell.x;
    candidate_c0[channel + 1u] = stable_cell.y;
    candidate_c0[channel + 2u] = stable_cell.z;
    candidate_c0[channel + 3u] = stable_cell.w;
    candidate_h0[channel] = stable_hidden.x;
    candidate_h0[channel + 1u] = stable_hidden.y;
    candidate_h0[channel + 2u] = stable_hidden.z;
    candidate_h0[channel + 3u] = stable_hidden.w;
  }
  workgroupBarrier();

  {
${s("layer1_gate", "params.lstm_bias1_offset")}
    // Initial recurrent h1 is also exact zero, so only candidate h0 contributes.
    let layer1_input_limit = select(${fa}u, ${R}u, initial);
    for (var k = 0u; k < layer1_input_limit; k += 2u) {
      var input_even = 0.0;
      if (k < ${R}u) {
        input_even = candidate_h0[k];
      } else {
        input_even = read_state(sequence, 2u, k - ${R}u);
      }
      let odd_k = k + 1u;
      var input_odd = 0.0;
      if (odd_k < ${R}u) {
        input_odd = candidate_h0[odd_k];
      } else {
        input_odd = read_state(sequence, 2u, odd_k - ${R}u);
      }
${i("layer1_gate", "params.lstm1_offset", "input_even", "k", "")}
${i("layer1_gate", "params.lstm1_offset", "input_odd", "odd_k", "_odd")}
    }
${cs("layer1_gate")}
  }
  workgroupBarrier();

  if (lane < ${R / 4}u) {
    let channel = lane * 4u;
    let input_gate = sigmoid_vec4(read_gate_vec4(channel));
    let forget_gate = sigmoid_vec4(read_gate_vec4(${R}u + channel));
    let cell_gate = stable_tanh_vec4(
      read_gate_vec4(${R * 2}u + channel)
    );
    let output_gate = sigmoid_vec4(
      read_gate_vec4(${R * 3}u + channel)
    );
    let cell = fma(
      forget_gate,
      read_state_vec4(sequence, 3u, channel),
      input_gate * cell_gate
    );
    let hidden = output_gate * stable_tanh_vec4(cell);
    let stable_cell = cell;
    let stable_hidden = hidden;
    candidate_c1[channel] = stable_cell.x;
    candidate_c1[channel + 1u] = stable_cell.y;
    candidate_c1[channel + 2u] = stable_cell.z;
    candidate_c1[channel + 3u] = stable_cell.w;
    candidate_h1[channel] = stable_hidden.x;
    candidate_h1[channel + 1u] = stable_hidden.y;
    candidate_h1[channel + 2u] = stable_hidden.z;
    candidate_h1[channel + 3u] = stable_hidden.w;
  }
  workgroupBarrier();

  if (lane < ${R / 4}u) {
    let output = lane * 4u;
    for (var component = 0u; component < 4u; component += 1u) {
      let channel = output + component;
      arena[predictor_scratch_index(sequence, 0u, channel)] =
        bitcast<u32>(candidate_h0[channel]);
      arena[predictor_scratch_index(sequence, 1u, channel)] =
        bitcast<u32>(candidate_c0[channel]);
      arena[predictor_scratch_index(sequence, 2u, channel)] =
        bitcast<u32>(candidate_h1[channel]);
      arena[predictor_scratch_index(sequence, 3u, channel)] =
        bitcast<u32>(candidate_c1[channel]);
    }
    var projection = read_weight_f32x4(
      params.decoder_projector_bias_offset,
      output
    );
    for (var k = 0u; k < ${R}u; k += 1u) {
      projection = fma(
        vec4<f32>(candidate_h1[k]),
        read_weight_vec4(
          params.decoder_projector_offset,
          k * ${R}u + output
        ),
        projection
      );
    }
    arena[predictor_scratch_index(sequence, 4u, output)] =
      bitcast<u32>(projection.x);
    arena[predictor_scratch_index(sequence, 4u, output + 1u)] =
      bitcast<u32>(projection.y);
    arena[predictor_scratch_index(sequence, 4u, output + 2u)] =
      bitcast<u32>(projection.z);
    arena[predictor_scratch_index(sequence, 4u, output + 3u)] =
      bitcast<u32>(projection.w);
  }
  storageBarrier();
  workgroupBarrier();
}

fn commit_predictor(sequence: u32, lane: u32) {
  for (var channel = lane; channel < ${R}u; channel += ${N}u) {
    arena[state_index(sequence, 0u, channel)] =
      arena[predictor_scratch_index(sequence, 0u, channel)];
    arena[state_index(sequence, 1u, channel)] =
      arena[predictor_scratch_index(sequence, 1u, channel)];
    arena[state_index(sequence, 2u, channel)] =
      arena[predictor_scratch_index(sequence, 2u, channel)];
    arena[state_index(sequence, 3u, channel)] =
      arena[predictor_scratch_index(sequence, 3u, channel)];
  }
  storageBarrier();
  workgroupBarrier();
}

fn choose_better(
  left_value: f32,
  left_id: u32,
  right_value: f32,
  right_id: u32,
) -> bool {
  return right_value > left_value ||
    (right_value == left_value && right_id < left_id);
}

fn reduce_joint_result(
  pair_slot: u32,
  lane: u32,
  subgroup_lane: u32,
  subgroup_slot: u32,
  local_token_value: f32,
  local_token_id: u32,
  local_duration_value: f32,
  local_duration_id: u32,
) {
  let subgroup_token_value = subgroupMax(local_token_value);
  let subgroup_token_id = subgroupMin(
    select(
      0xffffffffu,
      local_token_id,
      local_token_value == subgroup_token_value
    )
  );
  let subgroup_duration_value = subgroupMax(local_duration_value);
  let subgroup_duration_id = subgroupMin(
    select(
      0xffffffffu,
      local_duration_id,
      local_duration_value == subgroup_duration_value
    )
  );
  if (subgroup_lane == 0u) {
    token_values[subgroup_slot] = subgroup_token_value;
    token_ids[subgroup_slot] = subgroup_token_id;
    duration_values[subgroup_slot] = subgroup_duration_value;
    duration_ids[subgroup_slot] = subgroup_duration_id;
  }
  workgroupBarrier();

  if (lane == 0u) {
    var token_value = -3.402823466e+38;
    var token_id = 0xffffffffu;
    var duration_value = -3.402823466e+38;
    var duration_id = 0xffffffffu;
    for (
      var subgroup = 0u;
      subgroup < ${_t}u;
      subgroup += 1u
    ) {
      if (
        choose_better(
          token_value,
          token_id,
          token_values[subgroup],
          token_ids[subgroup]
        )
      ) {
        token_value = token_values[subgroup];
        token_id = token_ids[subgroup];
      }
      if (
        choose_better(
          duration_value,
          duration_id,
          duration_values[subgroup],
          duration_ids[subgroup]
        )
      ) {
        duration_value = duration_values[subgroup];
        duration_id = duration_ids[subgroup];
      }
    }
    if (pair_slot == 0u) {
      best_token_a = token_id;
      best_duration_a = duration_id;
    } else {
      best_token_b = token_id;
      best_duration_b = duration_id;
    }
  }
  workgroupBarrier();
}

fn run_joint_pair(
  sequence_a: u32,
  sequence_b: u32,
  active_a: bool,
  active_b: bool,
  lane: u32,
  subgroup_lane: u32,
  subgroup_slot: u32,
) {
  if (lane < ${R / 4}u) {
    let channel = lane * 4u;
    var joint_a = vec4<f32>(0.0);
    if (active_a) {
      let encoder_element =
        (sequence_a * params.frames + decode_time_a) * ${R}u +
        channel;
      let encoder_value = read_arena_vec4(
        params.encoder_offset,
        encoder_element
      );
      let decoder_value = read_predictor_scratch_vec4(
        sequence_a,
        4u,
        channel
      );
      joint_a = max(encoder_value + decoder_value, vec4<f32>(0.0));
    }
    joint_input_a[channel] = joint_a.x;
    joint_input_a[channel + 1u] = joint_a.y;
    joint_input_a[channel + 2u] = joint_a.z;
    joint_input_a[channel + 3u] = joint_a.w;

    var joint_b = vec4<f32>(0.0);
    if (active_b) {
      let encoder_element =
        (sequence_b * params.frames + decode_time_b) * ${R}u +
        channel;
      let encoder_value = read_arena_vec4(
        params.encoder_offset,
        encoder_element
      );
      let decoder_value = read_predictor_scratch_vec4(
        sequence_b,
        4u,
        channel
      );
      joint_b = max(encoder_value + decoder_value, vec4<f32>(0.0));
    }
    joint_input_b[channel] = joint_b.x;
    joint_input_b[channel + 1u] = joint_b.y;
    joint_input_b[channel + 2u] = joint_b.z;
    joint_input_b[channel + 3u] = joint_b.w;
  }
  workgroupBarrier();

${u}
}

@compute @workgroup_size(${N}, 1, 1)
fn main(
  @builtin(local_invocation_index) lane: u32,
  @builtin(subgroup_invocation_id) subgroup_lane: u32,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let sequence_a = group.x * 2u;
  let sequence_b = sequence_a + 1u;
  if (sequence_a >= params.batch_size) {
    return;
  }
  let has_sequence_b = sequence_b < params.batch_size;
  for (var item = lane; item < ${4 * R}u; item += ${N}u) {
    arena[params.state_offset + sequence_a * ${4 * R}u + item] = 0u;
    if (has_sequence_b) {
      arena[params.state_offset + sequence_b * ${4 * R}u + item] = 0u;
    }
  }
  if (lane == 0u) {
    output_count_a = 0u;
    output_count_b = 0u;
    decode_status_a = 0u;
    decode_status_b = 0u;
    symbols_at_time_a = 0u;
    symbols_at_time_b = 0u;
    emitted_nonblank_a = 0u;
    emitted_nonblank_b = 0u;
    encoded_length_a =
      min(
        min(arena[params.lengths_offset + sequence_a], params.frames),
        arena[params.decode_ends_offset + sequence_a]
      );
    decode_time_a =
      min(arena[params.decode_starts_offset + sequence_a], encoded_length_a);
    encoded_length_b = 0u;
    decode_time_b = 0u;
    if (has_sequence_b) {
      encoded_length_b =
        min(
          min(arena[params.lengths_offset + sequence_b], params.frames),
          arena[params.decode_ends_offset + sequence_b]
        );
      decode_time_b =
        min(arena[params.decode_starts_offset + sequence_b], encoded_length_b);
    }
  }
  storageBarrier();
  workgroupBarrier();

  // Chrome/Metal exposes fixed subgroup-32 execution on the target Apple GPU.
  let subgroup_slot = lane / ${Qt}u;

  // Prime each two-layer LSTM sequentially through the one predictor workspace.
  if (
    workgroupUniformLoad(&decode_time_a) <
    workgroupUniformLoad(&encoded_length_a)
  ) {
    prepare_predictor(sequence_a, 0u, true, lane);
  }
  if (
    workgroupUniformLoad(&decode_time_b) <
    workgroupUniformLoad(&encoded_length_b)
  ) {
    prepare_predictor(sequence_b, 0u, true, lane);
  }

  loop {
    let active_a =
      workgroupUniformLoad(&decode_time_a) <
      workgroupUniformLoad(&encoded_length_a);
    let active_b =
      workgroupUniformLoad(&decode_time_b) <
      workgroupUniformLoad(&encoded_length_b);
    if (!active_a && !active_b) {
      break;
    }
    run_joint_pair(
      sequence_a,
      sequence_b,
      active_a,
      active_b,
      lane,
      subgroup_lane,
      subgroup_slot
    );

    if (lane == 0u) {
      emitted_nonblank_a = 0u;
      emitted_nonblank_b = 0u;
      if (active_a) {
        let emission_time = decode_time_a;
        if (best_token_a != ${t}u) {
          emitted_nonblank_a = 1u;
          if (output_count_a < params.max_tokens) {
            let output = sequence_a * params.max_tokens + output_count_a;
            arena[params.tokens_offset + output] = best_token_a;
            arena[params.token_frames_offset + output] = emission_time;
            arena[params.token_durations_offset + output] = best_duration_a;
            output_count_a += 1u;
          } else {
            decode_status_a |= 1u;
          }
        }
        symbols_at_time_a += 1u;
        if (best_duration_a != 0u) {
          decode_time_a += best_duration_a;
          symbols_at_time_a = 0u;
        } else if (
          best_token_a == ${t}u ||
          symbols_at_time_a >= 10u
        ) {
          decode_time_a += 1u;
          symbols_at_time_a = 0u;
        }
      }
      if (active_b) {
        let emission_time = decode_time_b;
        if (best_token_b != ${t}u) {
          emitted_nonblank_b = 1u;
          if (output_count_b < params.max_tokens) {
            let output = sequence_b * params.max_tokens + output_count_b;
            arena[params.tokens_offset + output] = best_token_b;
            arena[params.token_frames_offset + output] = emission_time;
            arena[params.token_durations_offset + output] = best_duration_b;
            output_count_b += 1u;
          } else {
            decode_status_b |= 1u;
          }
        }
        symbols_at_time_b += 1u;
        if (best_duration_b != 0u) {
          decode_time_b += best_duration_b;
          symbols_at_time_b = 0u;
        } else if (
          best_token_b == ${t}u ||
          symbols_at_time_b >= 10u
        ) {
          decode_time_b += 1u;
          symbols_at_time_b = 0u;
        }
      }
    }
    workgroupBarrier();

    if (workgroupUniformLoad(&emitted_nonblank_a) != 0u) {
      let next_token = workgroupUniformLoad(&best_token_a);
      commit_predictor(sequence_a, lane);
      prepare_predictor(sequence_a, next_token, false, lane);
    }
    if (workgroupUniformLoad(&emitted_nonblank_b) != 0u) {
      let next_token = workgroupUniformLoad(&best_token_b);
      commit_predictor(sequence_b, lane);
      prepare_predictor(sequence_b, next_token, false, lane);
    }
  }

  // FluidAudio's v2/v3 decoder uses a bounded final-chunk continuation after
  // normal frame exhaustion. This adaptation preserves the native WebGPU decoder's
  // predictor state, while matching its probe-frame cycle and stopping rules.
  // Most windows skip this uniform branch entirely.
  // Stage storage-backed flags through workgroup memory so all barrier-
  // containing control flow is visibly uniform to WGSL validation.
  if (lane == 0u) {
    emitted_nonblank_a = select(
      0u,
      1u,
      arena[params.flush_finals_offset + sequence_a] != 0u &&
        arena[params.decode_starts_offset + sequence_a] < encoded_length_a
    );
    emitted_nonblank_b = 0u;
    if (has_sequence_b) {
      emitted_nonblank_b = select(
        0u,
        1u,
        arena[params.flush_finals_offset + sequence_b] != 0u &&
          arena[params.decode_starts_offset + sequence_b] < encoded_length_b
      );
    }
  }
  workgroupBarrier();
  let flush_requested_a =
    workgroupUniformLoad(&emitted_nonblank_a) != 0u;
  let flush_requested_b =
    workgroupUniformLoad(&emitted_nonblank_b) != 0u;
  if (flush_requested_a || flush_requested_b) {
    if (lane == 0u) {
      symbols_at_time_a = 0u;
      symbols_at_time_b = 0u;
      flush_blanks_a = 0u;
      flush_blanks_b = 0u;
      flush_time_a = decode_time_a;
      flush_time_b = decode_time_b;
    }
    workgroupBarrier();

    loop {
      let flush_active_a =
        flush_requested_a &&
        workgroupUniformLoad(&symbols_at_time_a) < 10u &&
        workgroupUniformLoad(&flush_blanks_a) < 5u;
      let flush_active_b =
        flush_requested_b &&
        workgroupUniformLoad(&symbols_at_time_b) < 10u &&
        workgroupUniformLoad(&flush_blanks_b) < 5u;
      if (!flush_active_a && !flush_active_b) {
        break;
      }

      if (lane == 0u) {
        if (flush_active_a) {
          let variation = symbols_at_time_a % 3u;
          if (variation == 0u) {
            decode_time_a = min(
              flush_time_a,
              min(
                arena[params.lengths_offset + sequence_a],
                params.frames
              ) - 1u
            );
          } else if (variation == 1u) {
            decode_time_a = min(encoded_length_a - 1u, params.frames - 1u);
          } else {
            decode_time_a = min(
              max(encoded_length_a, 2u) - 2u,
              params.frames - 1u
            );
          }
        }
        if (flush_active_b) {
          let variation = symbols_at_time_b % 3u;
          if (variation == 0u) {
            decode_time_b = min(
              flush_time_b,
              min(
                arena[params.lengths_offset + sequence_b],
                params.frames
              ) - 1u
            );
          } else if (variation == 1u) {
            decode_time_b = min(encoded_length_b - 1u, params.frames - 1u);
          } else {
            decode_time_b = min(
              max(encoded_length_b, 2u) - 2u,
              params.frames - 1u
            );
          }
        }
      }
      workgroupBarrier();
      run_joint_pair(
        sequence_a,
        sequence_b,
        flush_active_a,
        flush_active_b,
        lane,
        subgroup_lane,
        subgroup_slot
      );

      if (lane == 0u) {
        emitted_nonblank_a = 0u;
        emitted_nonblank_b = 0u;
        if (flush_active_a) {
          if (best_token_a == ${t}u) {
            flush_blanks_a += 1u;
          } else {
            flush_blanks_a = 0u;
            emitted_nonblank_a = 1u;
            if (output_count_a < params.max_tokens) {
              let output = sequence_a * params.max_tokens + output_count_a;
              arena[params.tokens_offset + output] = best_token_a;
              arena[params.token_frames_offset + output] =
                min(flush_time_a, encoded_length_a - 1u);
              arena[params.token_durations_offset + output] = best_duration_a;
              output_count_a += 1u;
            } else {
              decode_status_a |= 1u;
            }
          }
          flush_time_a = min(
            flush_time_a + max(1u, best_duration_a),
            encoded_length_a
          );
          symbols_at_time_a += 1u;
        }
        if (flush_active_b) {
          if (best_token_b == ${t}u) {
            flush_blanks_b += 1u;
          } else {
            flush_blanks_b = 0u;
            emitted_nonblank_b = 1u;
            if (output_count_b < params.max_tokens) {
              let output = sequence_b * params.max_tokens + output_count_b;
              arena[params.tokens_offset + output] = best_token_b;
              arena[params.token_frames_offset + output] =
                min(flush_time_b, encoded_length_b - 1u);
              arena[params.token_durations_offset + output] = best_duration_b;
              output_count_b += 1u;
            } else {
              decode_status_b |= 1u;
            }
          }
          flush_time_b = min(
            flush_time_b + max(1u, best_duration_b),
            encoded_length_b
          );
          symbols_at_time_b += 1u;
        }
      }
      workgroupBarrier();

      if (workgroupUniformLoad(&emitted_nonblank_a) != 0u) {
        let next_token = workgroupUniformLoad(&best_token_a);
        commit_predictor(sequence_a, lane);
        prepare_predictor(sequence_a, next_token, false, lane);
      }
      if (workgroupUniformLoad(&emitted_nonblank_b) != 0u) {
        let next_token = workgroupUniformLoad(&best_token_b);
        commit_predictor(sequence_b, lane);
        prepare_predictor(sequence_b, next_token, false, lane);
      }
    }
  }

  if (lane == 0u) {
    arena[params.counts_offset + sequence_a] = output_count_a;
    arena[params.status_offset + sequence_a] = decode_status_a;
    if (has_sequence_b) {
      arena[params.counts_offset + sequence_b] = output_count_b;
      arena[params.status_offset + sequence_b] = decode_status_b;
    }
  }
}
`;
}
function yf(e) {
	let t = e;
	t = fr(t, `enable subgroups;
`, "");
	for (const o of [
		"token_values: array<f32",
		"token_ids: array<u32",
		"duration_values: array<f32",
		"duration_ids: array<u32"
	]) t = fr(t, `var<workgroup> ${o}, ${_t}>;`, `var<workgroup> ${o}, ${N}>;`);
	const r = t.indexOf("fn reduce_joint_result("), a = t.indexOf("fn run_joint_pair(", r);
	if (r < 0 || a < 0) throw new Error("Unable to construct portable TDT reduction");
	t = t.slice(0, r) + Sf() + `

` + t.slice(a), t = fr(t, `  lane: u32,
  subgroup_lane: u32,
  subgroup_slot: u32,
) {`, `  lane: u32,
) {`), t = t.replaceAll(`    lane,
    subgroup_lane,
    subgroup_slot,
    local_token_value_`, `    lane,
    local_token_value_`), t = fr(t, `  @builtin(local_invocation_index) lane: u32,
  @builtin(subgroup_invocation_id) subgroup_lane: u32,
  @builtin(workgroup_id) group: vec3<u32>,`, `  @builtin(local_invocation_index) lane: u32,
  @builtin(workgroup_id) group: vec3<u32>,`), t = fr(t, `  // Chrome/Metal exposes fixed subgroup-32 execution on the target Apple GPU.
  let subgroup_slot = lane / ${Qt}u;

`, ""), t = t.replaceAll(`      lane,
      subgroup_lane,
      subgroup_slot
    );`, `      lane
    );`), t = t.replaceAll(`        lane,
        subgroup_lane,
        subgroup_slot
      );`, `        lane
      );`);
	const n = t.indexOf("subgroup");
	if (n >= 0) throw new Error("Portable TDT shader retained a subgroup dependency near: " + t.slice(Math.max(0, n - 40), n + 80));
	return t;
}
function Sf() {
	return `fn reduce_joint_result(
  pair_slot: u32,
  lane: u32,
  local_token_value: f32,
  local_token_id: u32,
  local_duration_value: f32,
  local_duration_id: u32,
) {
  token_values[lane] = local_token_value;
  token_ids[lane] = local_token_id;
  duration_values[lane] = local_duration_value;
  duration_ids[lane] = local_duration_id;
  workgroupBarrier();

  if (lane < ${_t}u) {
    let base = lane * ${Qt}u;
    var token_value = token_values[base];
    var token_id = token_ids[base];
    var duration_value = duration_values[base];
    var duration_id = duration_ids[base];
    for (var member = 1u; member < ${Qt}u; member += 1u) {
      let right = base + member;
      if (
        choose_better(
          token_value,
          token_id,
          token_values[right],
          token_ids[right]
        )
      ) {
        token_value = token_values[right];
        token_id = token_ids[right];
      }
      if (
        choose_better(
          duration_value,
          duration_id,
          duration_values[right],
          duration_ids[right]
        )
      ) {
        duration_value = duration_values[right];
        duration_id = duration_ids[right];
      }
    }
    token_values[base] = token_value;
    token_ids[base] = token_id;
    duration_values[base] = duration_value;
    duration_ids[base] = duration_id;
  }
  workgroupBarrier();

  if (lane == 0u) {
    var token_value = -3.402823466e+38;
    var token_id = 0xffffffffu;
    var duration_value = -3.402823466e+38;
    var duration_id = 0xffffffffu;
    for (
      var virtual_group = 0u;
      virtual_group < ${_t}u;
      virtual_group += 1u
    ) {
      let winner = virtual_group * ${Qt}u;
      if (
        choose_better(
          token_value,
          token_id,
          token_values[winner],
          token_ids[winner]
        )
      ) {
        token_value = token_values[winner];
        token_id = token_ids[winner];
      }
      if (
        choose_better(
          duration_value,
          duration_id,
          duration_values[winner],
          duration_ids[winner]
        )
      ) {
        duration_value = duration_values[winner];
        duration_id = duration_ids[winner];
      }
    }
    if (pair_slot == 0u) {
      best_token_a = token_id;
      best_duration_a = duration_id;
    } else {
      best_token_b = token_id;
      best_duration_b = duration_id;
    }
  }
  workgroupBarrier();
}`;
}
function fr(e, t, r) {
	if (!e.includes(t)) throw new Error(`Unable to construct portable TDT shader: ${t}`);
	return e.replace(t, r);
}
const In = 40, Ef = "batch", vf = "submit-to-readback-wall", kf = [], Tr = 2048, Pf = 32 * 1024, $f = 176861, Rf = 177045, Bf = 4 * 640, Af = 5 * 640, ue = Uint32Array.BYTES_PER_ELEMENT, Su = 3;
const mn = 27, ps = mn - 1;
const Tf = "queue-drained-subsampling-layer-projector-decoder", _s = In * 128 * Ze * Float32Array.BYTES_PER_ELEMENT, Eu = Su * In * ue;
function Lf(e, t) {
	if (e.pianissimoSv && t !== "fp16") throw new Error("Pianissimo SV requires WebGPU shader-f16");
	return t === "fp16" ? e.fp16ModelUrl : e.fp32ModelUrl;
}
function Mf(e, t) {
	if (e.blankTokenId !== t.blankTokenId) throw new Error("Tokenizer blank token does not match the model");
	if (e.vocabularySize !== t.vocabularySize) throw new Error("Tokenizer vocabulary size does not match the model");
}
var Cf = class {
	tail = Promise.resolve();
	async acquire() {
		const e = this.tail;
		let t;
		const r = new Promise((n) => {
			t = n;
		});
		this.tail = e.then(() => r), await e;
		let a = !1;
		return () => {
			a || (a = !0, t());
		};
	}
}, If = class {
	device;
	model;
	fbank;
	tokenizer;
	inferenceCompute;
	inferenceSlots;
	preferredBatchSize;
	maxInFlightBatches;
	diagnostics;
	previousFbankWindow;
	preparedFbankBatch;
	featureStaging;
	graphSubmissionGate = new Cf();
	disposed = !1;
	gpuError;
	uncapturedErrorListener = (e) => {
		this.gpuError ??= /* @__PURE__ */ new Error(`WebGPU ${e.error.constructor.name}: ${e.error.message}`);
	};
	constructor(e, t, r, a, n, o, s) {
		if (this.device = e, this.model = r, this.fbank = a, this.tokenizer = n, this.inferenceCompute = o, this.inferenceSlots = s, s.length !== 2) throw new Error("Raw WebGPU engine requires 2 inference slots");
		const i = o.encoderGraph, u = i.transientPaletteParameterPoolBytes * 1, l = i.plan.precision === "fp16" ? Si : Ii, c = l * 1, d = gn(o.decoderLayout, i.batchSize).readbackByteLength;
		this.preferredBatchSize = i.batchSize, this.maxInFlightBatches = s.length, e.addEventListener("uncapturederror", this.uncapturedErrorListener), e.lost.then((h) => {
			!this.disposed && h.reason !== "destroyed" && (this.gpuError ??= /* @__PURE__ */ new Error(`WebGPU device lost (${h.reason}): ${h.message}`));
		}), this.diagnostics = Object.freeze({
			backend: "raw-webgpu-wgsl-and-simd-wasm",
			model: r.manifest.source.repository,
			revision: r.manifest.source.revision,
			encoderIntermediateSize: r.manifest.config.intermediateSize,
			encoderWeightFormat: r.manifest.config.encoderWeightFormat,
			modelPackageFormat: r.manifest.format,
			executionPrecision: t.executionProfile.precision,
			executionSelection: t.executionProfile.precision === "fp16" ? "adapter-exposes-shader-f16" : "adapter-does-not-expose-shader-f16",
			kernelBackend: t.executionProfile.kernelBackend,
			kernelSelection: t.executionProfile.kernelBackend === "subgroups" ? "adapter-exposes-fixed-32-lane-subgroups" : "adapter-lacks-compatible-subgroups",
			...i.portableF16GemmLoadEncoding === null ? {} : { portableF16GemmLoadEncoding: i.portableF16GemmLoadEncoding },
			modelPrecision: r.precision,
			modelManifestUrl: r.manifestUrl,
			modelManifestSha256: r.manifestSha256,
			modelManifestListedBytes: r.manifestListedBytes,
			batchSize: this.preferredBatchSize,
			maxInFlightBatches: this.maxInFlightBatches,
			inferenceSlotCount: s.length,
			encoderGraphCount: 1,
			subsamplingMicrobatchSize: i.plan.subsamplingMicrobatchSize,
			gemmAccumulation: i.plan.precision === "fp16" ? "float16" : "float32",
			adapter: t.adapterInfo,
			requiredWebGpuFeatures: t.requiredFeatures,
			webGpuFeatures: t.stockFeatures,
			modelRuntimeGpuBytes: r.memory.runtimeGpuBytes,
			modelPackedDownloadBytes: r.memory.packedDownloadBytes,
			modelRetainedGpuBytes: r.memory.retainedRuntimeBytes,
			modelExpandedGpuBytes: r.memory.expandedRuntimeBytes,
			modelLargestRuntimeShardBytes: r.memory.largestRuntimeShardBytes,
			modelLoaderPeakGpuBytes: r.memory.loaderPeakGpuBytes,
			modelRuntimeBufferCount: r.memory.runtimeBufferCount,
			modelTransientWeightScratchBytesPerGraph: l,
			modelTransientWeightScratchCount: 1,
			modelTransientWeightScratchTotalBytes: c,
			modelTransientWeightParameterPoolBytesPerGraph: i.transientPaletteParameterPoolBytes,
			modelTransientWeightParameterPoolCount: 1,
			modelTransientWeightParameterPoolBufferCountPerGraph: 1,
			modelTransientWeightParameterPoolUsedSlotsPerGraph: i.transientPaletteParameterPoolUsedSlots,
			modelTransientWeightParameterPoolTotalBytes: u,
			modelTransientWeightMatrixCount: i.transientPaletteMatrixCount,
			modelTransientWeightExpansionDispatchesPerGraph: i.transientPaletteExpansionDispatches,
			modelTransientWeightExpandedBytesPerGraph: i.transientPaletteExpandedBytesPerGraph,
			modelSteadyGpuBytes: r.memory.runtimeGpuBytes + c + u,
			activationArenaBytes: i.arena.byteLength,
			activationArenaCount: 1,
			activationArenaBufferCount: i.arena.bufferCount,
			activationArenaBufferBytes: i.arena.bufferByteLengths,
			activationArenaLargestBufferBytes: i.arena.largestBufferByteLength,
			activationArenaTotalBytes: i.arena.byteLength * 1,
			encoderUniformParameterPoolBytesPerGraph: i.uniformParameterPoolBytes,
			encoderUniformParameterPoolCount: 1,
			encoderUniformParameterPoolBufferCountPerGraph: i.uniformParameterPoolBufferCount,
			encoderUniformParameterPoolUsedSlotsPerGraph: i.uniformParameterPoolUsedSlots,
			encoderUniformParameterPoolTotalBytes: i.uniformParameterPoolBytes * 1,
			decoderDispatchCount: 1,
			decoderReadbackBytesPerSlot: d,
			decoderReadbackCount: s.length,
			decoderReadbackTotalBytes: d * s.length,
			decoderControlStagingBytes: Eu,
			decoderControlStagingBufferCount: 1,
			wasmHeapBytes: a.memoryStats.heapBytes,
			fbankMode: "local-simd-wasm",
			featureStagingBytes: _s,
			featureStagingBufferCount: 1,
			fbankHopSamples: a.hopSamples,
			decoderMode: "gpu",
			tdtRecurrentState: "f32",
			featureUploadMode: Ef,
			encoderPreset: "full",
			gpuTimingSource: vf,
			gpuSubmissionMode: Tf,
			encoderCommandBuffersPerGraph: 26,
			commandBuffersPerGraph: mn,
			queueDrainFencesPerGraph: ps,
			cooperativeGpuTaskYieldsPerGraph: ps,
			cooperativeGpuIdleMilliseconds: 1,
			maxQueuedParakeetCommandBuffers: 1,
			graphSubmissionConcurrency: 1,
			conformerLayersPerCommandBuffer: 1,
			maxTokensPerWindow: Tr
		}), r.releaseInitializationMetadata();
	}
	beginTranscription() {
		if (this.assertAlive(), this.inferenceSlots.some((e) => e.busy)) throw new Error("Cannot begin transcription with inference in flight");
		this.previousFbankWindow = void 0, this.preparedFbankBatch = void 0, this.fbank.resetReuse();
	}
	prepareWindowBatch(e, t) {
		if (this.assertAlive(), this.preparedFbankBatch !== void 0) throw new Error("A prepared FBank batch is already pending");
		const r = this.acquireInferenceSlot();
		let a;
		try {
			a = this.fbank.beginPreparedBatch(e, t);
		} catch (s) {
			throw r.busy = !1, s;
		}
		const n = {
			inferenceSlot: r,
			batchSize: e,
			sampleCount: t,
			windows: [],
			validFeatureCounts: [],
			featureStaging: this.featureStagingForBatch(e),
			releaseGraphSubmission: void 0,
			frontendMs: 0,
			finished: !1
		};
		this.preparedFbankBatch = n;
		let o = !0;
		return {
			samples: a,
			commit: (s, i, u) => {
				if (this.assertAlive(), !o || this.preparedFbankBatch !== n) throw new Error("Prepared FBank batch is no longer active");
				if (i !== n.windows.length || i >= n.batchSize) throw new RangeError(`Prepared FBank item index must be ${n.windows.length}`);
				if (s.windowSampleCount !== n.sampleCount) throw new RangeError("Prepared FBank window shape changed");
				const l = performance.now();
				let c;
				if (u !== void 0) {
					const p = u.sampleOffset + u.frameCount * $;
					if (!Number.isSafeInteger(u.sampleOffset) || u.sampleOffset < 0 || !Number.isSafeInteger(u.frameCount) || u.frameCount < 1 || p > s.validSampleCount) throw new RangeError("Incremental RMS range exceeds the real PCM window");
					c = this.fbank.computeRmsBits(u.sampleOffset, u.frameCount);
				}
				const d = {
					startSample: s.sourceStartSample,
					sampleCount: s.windowSampleCount,
					validSampleCount: s.validSampleCount
				}, h = Qu(this.previousFbankWindow, d), f = this.fbank.computePreparedItem(i, {
					reusableFrameShift: h,
					validSampleCount: s.validSampleCount
				});
				if (f.frameCount !== 1501 || f.binCount !== 128) throw new Error("SIMD Wasm frontend returned an incompatible feature shape");
				return n.featureStaging.set(f.data, i * 128 * Ze), n.validFeatureCounts.push(f.validFrameCount), n.windows.push(s), n.frontendMs += performance.now() - l, this.previousFbankWindow = d, c;
			},
			finish: async () => {
				if (this.assertAlive(), !o || this.preparedFbankBatch !== n) throw new Error("Prepared FBank batch is no longer active");
				if (n.windows.length !== n.batchSize) throw new Error(`Prepared ${n.windows.length}/${n.batchSize} windows`);
				const s = performance.now();
				this.fbank.finishPreparedBatch(), n.frontendMs += performance.now() - s;
				const i = await this.graphSubmissionGate.acquire();
				try {
					if (this.assertAlive(), !o || this.preparedFbankBatch !== n) throw new Error("Prepared FBank batch is no longer active");
					n.releaseGraphSubmission = i;
					const u = performance.now();
					this.inferenceCompute.encoderGraph.uploadFeatures(n.featureStaging), n.frontendMs += performance.now() - u, n.finished = !0, o = !1;
				} catch (u) {
					throw n.releaseGraphSubmission = void 0, i(), u;
				}
			},
			abort: () => {
				const s = this.preparedFbankBatch === n;
				!o && !s || (o = !1, s && (this.preparedFbankBatch = void 0, ku(n), n.inferenceSlot.busy = !1, this.previousFbankWindow = void 0, this.fbank.resetReuse()));
			}
		};
	}
	async transcribeWindows(e, t, r) {
		const a = this.preparedFbankBatch;
		this.preparedFbankBatch = void 0;
		try {
			this.assertAlive();
		} catch (i) {
			throw ra(a), i;
		}
		if (e.length < 1 || e.length > this.preferredBatchSize) throw ra(a), /* @__PURE__ */ new RangeError(`Raw WebGPU engine batch must contain 1-${this.preferredBatchSize} windows`);
		const n = performance.now();
		if (a === void 0 || !a.finished || a.batchSize !== e.length || a.windows.length !== e.length || !e.every((i, u) => Vf(i, a.windows[u]))) throw ra(a), /* @__PURE__ */ new Error("Raw WebGPU inference requires a complete prepared FBank batch");
		const o = a.inferenceSlot;
		let s = a.releaseGraphSubmission;
		if (a.releaseGraphSubmission = void 0, s === void 0) throw o.busy = !1, /* @__PURE__ */ new Error("Raw WebGPU inference requires graph-submission ownership");
		if (!e.every((i) => i.samples.length === i.windowSampleCount && i.samples.byteLength === i.windowSampleCount * Float32Array.BYTES_PER_ELEMENT)) throw s(), s = void 0, o.busy = !1, /* @__PURE__ */ new RangeError(`Local FBank source windows must contain ${a.sampleCount} samples`);
		if (!o.busy) throw s(), s = void 0, /* @__PURE__ */ new Error("Prepared inference slot was released prematurely");
		try {
			mt(t);
			const i = a.validFeatureCounts.map((v) => Math.max(1, v)), u = hu(i), l = a.frontendMs + performance.now() - n;
			mt(t), this.device.pushErrorScope("validation");
			const { encoderGraph: c, decoderDispatch: d, decoderLayout: h } = this.inferenceCompute, f = new Uint32Array(Su * h.batchCapacity), p = f.subarray(0, h.batchCapacity), _ = f.subarray(h.batchCapacity, h.batchCapacity * 2), b = f.subarray(h.batchCapacity * 2);
			for (let v = 0; v < e.length; v += 1) {
				const V = e[v];
				Of(V, u[v]);
				const ce = V.decodeStartFrame, _e = V.decodeEndFrame;
				p[v] = ce, _[v] = _e, b[v] = V.flushFinal ? 1 : 0;
			}
			this.device.queue.writeBuffer(this.inferenceCompute.decoderControlStaging, 0, f);
			const w = [...c.encodeSubmissionChunks(i)], g = this.device.createCommandEncoder({ label: "parakeet-decoder-and-readback" });
			jf(g, this.inferenceCompute.decoderControlStaging, c, h), d.encode(g, void 0, e.length);
			const y = gn(h, e.length);
			if (Hf(g, c.arena.bufferFor(h.tokens), o.decoderReadback, y), w.push(g.finish({ label: "parakeet-decoder-and-readback" })), w.length !== mn) throw new Error("Inference command-buffer topology changed");
			const B = this.device.popErrorScope(), k = performance.now();
			await xf(this.device.queue, w, t, vu, r === void 0 ? void 0 : (v, V) => {
				r({
					completedWorkUnits: v,
					totalWorkUnits: V
				});
			});
			const [O, A] = await Promise.all([B, this.mapDecoderOutput(o, y)]);
			if (O !== null) throw new Error(`WebGPU validation failed: ${O.message}`);
			this.throwGpuError(), mt(t), r?.({
				completedWorkUnits: w.length,
				totalWorkUnits: w.length
			});
			const P = performance.now() - k;
			s(), s = void 0, mt(t);
			const F = 0, pe = P;
			await new Promise((v) => setTimeout(v, 0)), mt(t);
			const H = e.length, G = [];
			for (let v = 0; v < e.length; v += 1) {
				if (a.validFeatureCounts[v] === 0) {
					G.push({
						tokens: [],
						timings: {
							frontendMs: l / H,
							encoderMs: pe / H,
							decoderMs: F / H
						}
					});
					continue;
				}
				const V = [], ce = this.readWord(A, y, y.metadata, v);
				if ((this.readWord(A, y, y.metadata, e.length + v) & 1) !== 0) throw new Error(`TDT output overflow for window ${e[v].index}`);
				if (ce > Tr) throw new Error(`TDT decoder returned an invalid token count ${ce}`);
				const _e = v * Tr;
				for (let U = 0; U < ce; U += 1) {
					const we = _e + U, X = this.readWord(A, y, y.tokens, we), Be = this.readWord(A, y, y.tokenFrames, we), ae = this.readWord(A, y, y.tokenDurations, we);
					V.push({
						tokenId: X,
						frameIndex: Be,
						durationFrames: ae
					});
				}
				const q = vc(V, e[v]);
				G.push({
					tokens: q,
					timings: {
						frontendMs: l / H,
						encoderMs: pe / H,
						decoderMs: F / H
					}
				});
			}
			return G;
		} finally {
			s?.(), o.decoderReadback.mapState === "mapped" && o.decoderReadback.unmap(), o.busy = !1;
		}
	}
	decodeTokenIds(e) {
		return this.assertAlive(), this.tokenizer.decode(e);
	}
	tokenPiece(e) {
		return this.assertAlive(), this.tokenizer.pieceForTokenId(e);
	}
	dispose() {
		if (!this.disposed) {
			this.disposed = !0, ra(this.preparedFbankBatch), this.preparedFbankBatch = void 0, this.device.removeEventListener("uncapturederror", this.uncapturedErrorListener);
			for (const e of this.inferenceSlots) e.decoderReadback.mapState === "mapped" && e.decoderReadback.unmap(), e.decoderReadback.destroy();
			this.inferenceCompute.decoderDispatch.destroy(), this.inferenceCompute.decoderControlStaging.destroy(), this.inferenceCompute.encoderGraph.destroy(), this.model.destroy(), this.fbank.dispose(), this.device.destroy();
		}
	}
	acquireInferenceSlot() {
		const e = this.inferenceSlots.find((t) => !t.busy);
		if (e === void 0) throw new Error("Raw WebGPU engine supports at most 2 in-flight batches");
		return e.busy = !0, e;
	}
	featureStagingForBatch(e) {
		this.featureStaging ??= new Float32Array(_s / Float32Array.BYTES_PER_ELEMENT);
		const t = e * 128 * Ze;
		return this.featureStaging.subarray(0, t);
	}
	async mapDecoderOutput(e, t) {
		return await e.decoderReadback.mapAsync(GPUMapMode.READ, 0, t.readbackByteLength), new Uint32Array(e.decoderReadback.getMappedRange(0, t.readbackByteLength));
	}
	readWord(e, t, r, a) {
		const n = r.byteOffset + a * ue;
		if (n < r.byteOffset || n + ue > r.byteOffset + r.byteLength || n + ue > t.readbackByteLength) throw new RangeError(`Decoder read exceeded ${r.label}`);
		return e[n / ue];
	}
	assertAlive() {
		if (this.disposed) throw new Error("Raw WebGPU Parakeet engine was disposed");
		this.throwGpuError();
	}
	throwGpuError() {
		if (this.gpuError !== void 0) throw this.gpuError;
	}
};
async function xf(e, t, r, a = vu, n) {
	if (t.length === 0) throw new RangeError("At least one GPU command buffer is required");
	for (let o = 0; o < t.length; o += 1) {
		mt(r);
		const s = t[o];
		if (e.submit([s]), o === t.length - 1) break;
		await e.onSubmittedWorkDone(), mt(r);
		const i = a();
		try {
			n?.(o + 1, t.length);
		} catch (u) {
			throw await i, u;
		}
		await i, mt(r);
	}
}
function vu() {
	return new Promise((e) => {
		setTimeout(e, 1);
	});
}
function ku(e) {
	const t = e.releaseGraphSubmission;
	t !== void 0 && (e.releaseGraphSubmission = void 0, t());
}
function ra(e) {
	e !== void 0 && (ku(e), e.inferenceSlot.busy = !1);
}
function Of(e, t) {
	if (!Number.isSafeInteger(t) || t < 1 || t > 188) throw new RangeError("validEncoderLength is outside graph capacity");
	if (!Number.isSafeInteger(e.decodeStartFrame) || e.decodeStartFrame < 0 || !Number.isSafeInteger(e.decodeEndFrame) || e.decodeEndFrame <= e.decodeStartFrame || e.decodeEndFrame > 188 || e.decodeStartFrame >= t) throw new RangeError(`Window ${e.index} has an invalid decoder range for its valid encoder output`);
}
const Ff = async (e, t) => {
	const r = t.onProgress, a = Math.max(yl, fu().byteLength);
	r?.({
		phase: "webgpu",
		fraction: 0
	}), t.signal?.throwIfAborted();
	const n = await jc({
		optionalFeatures: kf,
		requiredLimits: {
			maxBufferSize: a,
			maxStorageBufferBindingSize: a,
			maxComputeWorkgroupStorageSize: Pf
		}
	}), { device: o, report: s } = n;
	if (s.requiredFeatures.some((d) => !o.features.has(d))) throw o.destroy(), /* @__PURE__ */ new Error("Raw Parakeet WebGPU inference did not enable its selected profile");
	try {
		t.signal?.throwIfAborted();
	} catch (d) {
		throw o.destroy(), d;
	}
	r?.({
		phase: "webgpu",
		fraction: 1
	});
	let i, u, l;
	const c = [];
	try {
		const d = Lf(e, n.executionProfile.precision), h = async () => {
			r?.({
				phase: "wasm",
				fraction: 0
			}), i = await Ju.create(e.wasmUrl, t.signal), t.signal?.throwIfAborted(), r?.({
				phase: "wasm",
				fraction: 1
			});
		};
		if (t.modelSource === "cache-or-network" && await h(), u = await Nf(o, d, n.executionProfile.precision, t, e.pianissimoSv), t.modelSource === "cache-only" && await h(), i === void 0) throw new Error("Parakeet FBank Wasm was not initialized");
		const f = mc.fromJSON(u.tokenizer, u.manifest.config.blankTokenId);
		Mf(f, u.manifest.config), r?.({
			phase: "pipelines",
			fraction: 0
		}), t.signal?.throwIfAborted(), l = await qf(o, u, n.executionProfile), r?.({
			phase: "pipelines",
			fraction: .5
		});
		for (let p = 0; p < 2; p += 1) c.push(Df(o, l, p)), r?.({
			phase: "pipelines",
			fraction: .5 + .5 * (p + 1) / 2
		});
		return t.signal?.throwIfAborted(), new If(o, s, u, i, f, l, c);
	} catch (d) {
		for (const h of c) h.decoderReadback.destroy();
		throw l?.decoderDispatch.destroy(), l?.decoderControlStaging.destroy(), l?.encoderGraph.destroy(), u?.destroy(), i?.dispose(), o.destroy(), d;
	}
};
async function Nf(e, t, r, a, n = !1) {
	let o;
	const s = new ec(n ? {
		url: t,
		...yt.manifest
	} : Uf(t, r), {
		cacheOnly: a.modelSource === "cache-only",
		crossOriginStorageBundle: n ? yt.bundle : r === "fp16" ? sl : il,
		fetch: (u, l) => {
			if (o === void 0) throw new Error("The Parakeet model fetch attempt has not started");
			return o(u, l);
		}
	});
	let i = 0;
	try {
		return await dc(async (u) => (o = u.fetch, await Nl.load(e, t, {
			expectedPrecision: r,
			pianissimoSv: n,
			fetch: s.fetch,
			...a.signal === void 0 ? {} : { signal: a.signal },
			onManifest: async (l) => {
				s.registerAssets(Wf(t, l)), s.setCrossOriginStorageBundleLayout(Jl(t, l)), a.modelSource === "cache-only" && await s.requireCachedAssets(Gf(t, l));
			},
			...a.onProgress === void 0 ? {} : { onProgress(l) {
				a.onProgress?.({
					phase: l.phase,
					fraction: l.totalBytes === 0 ? 0 : l.loadedBytes / l.totalBytes,
					loadedBytes: l.loadedBytes,
					totalBytes: l.totalBytes
				});
			} }
		})), {
			...a.signal === void 0 ? {} : { signal: a.signal },
			cleanup: async (u) => {
				await s.cancelInFlight(u);
			},
			recover: () => a.modelSource === "cache-only" || !(s.consumeCacheCorruption() && i < s.maximumCorruptionRetries) ? !1 : (i += 1, a.onProgress?.({
				phase: "cache",
				fraction: 0,
				message: "Replacing a damaged cached model file"
			}), !0),
			onRetry: (u) => {
				a.onProgress?.({
					phase: "retry",
					fraction: 0,
					attempt: u.nextAttempt,
					maxAttempts: u.maxAttempts,
					message: `Temporary model ${u.error.phase} failure; retrying in ${Math.max(.1, u.delayMs / 1e3).toFixed(1)} seconds`
				});
			}
		});
	} catch (u) {
		throw a.modelSource === "cache-only" && (u instanceof ct || s.consumeCacheCorruption()) ? new ct() : u;
	} finally {
		o = void 0, await s.settle();
	}
}
function Uf(e, t) {
	return {
		url: e,
		byteLength: t === "fp16" ? $f : Rf,
		sha256: t === "fp16" ? Cs : Is
	};
}
function Wf(e, t) {
	return t.files.map((r) => ({
		url: new URL(r.name, Pu(e)).href,
		byteLength: r.byteLength,
		sha256: r.sha256
	}));
}
function Gf(e, t) {
	const r = Ns(t), a = t.files.find((n) => n.name === "tokenizer.json");
	if (a === void 0) throw new Error("Selected model manifest is missing tokenizer.json");
	return [...r.shards.map(({ file: n }) => n), a].map((n) => ({
		url: new URL(n.name, Pu(e)).href,
		byteLength: n.byteLength,
		sha256: n.sha256
	}));
}
function Pu(e) {
	return new URL(e, globalThis.location?.href ?? "http://localhost/");
}
async function qf(e, t, r) {
	let a, n, o;
	try {
		a = await Gh.create(e, t, r);
		const s = zf(a, Tr), i = await Xh.create(e, a.arena, t, r);
		return o = e.createBuffer({
			label: "parakeet-decoder-control-staging",
			size: Eu,
			usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
		}), n = i.createDispatch({
			label: "parakeet-persistent-tdt-decode",
			...a.decoderInput(),
			state: s.state,
			decodeStarts: s.decodeStarts,
			decodeEnds: s.decodeEnds,
			flushFinals: s.flushFinals,
			predictorScratch: s.predictorScratch,
			tokens: s.tokens,
			tokenFrames: s.tokenFrames,
			tokenDurations: s.tokenDurations,
			metadata: s.metadata,
			maxTokens: Tr
		}), {
			encoderGraph: a,
			decoderDispatch: n,
			decoderLayout: s,
			decoderControlStaging: o
		};
	} catch (s) {
		throw n?.destroy(), o?.destroy(), a?.destroy(), s;
	}
}
function Df(e, t, r) {
	return {
		decoderReadback: e.createBuffer({
			label: `parakeet-decoder-readback-${r}`,
			size: gn(t.decoderLayout, t.encoderGraph.batchSize).readbackByteLength,
			usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
		}),
		busy: !1
	};
}
function zf(e, t) {
	const r = e.batchSize, a = e.plan.decoderScratch;
	let n = a.byteOffset;
	const o = (_, b) => {
		n = gt(n, 256);
		const w = e.arena.slice(_, n, b, a.bufferIndex ?? 0);
		return n += b, w;
	}, s = o("tdt-state", r * Bf * Float32Array.BYTES_PER_ELEMENT), i = o("tdt-decode-starts", r * ue), u = o("tdt-decode-ends", r * ue), l = o("tdt-flush-finals", r * ue), c = o("tdt-predictor-scratch", r * Af * Float32Array.BYTES_PER_ELEMENT), d = o("tdt-tokens", r * t * ue), h = o("tdt-token-frames", r * t * ue), f = o("tdt-token-durations", r * t * ue), p = o("tdt-metadata", r * 2 * ue);
	if (n > a.byteOffset + a.byteLength) throw new Error("TDT scratch does not fit the post-encoder activation slot");
	return {
		batchCapacity: r,
		maxTokens: t,
		decodeStarts: i,
		decodeEnds: u,
		flushFinals: l,
		state: s,
		predictorScratch: c,
		tokens: d,
		tokenFrames: h,
		tokenDurations: f,
		metadata: p
	};
}
function jf(e, t, r, a) {
	const n = a.batchCapacity * ue, o = [
		a.decodeStarts,
		a.decodeEnds,
		a.flushFinals
	];
	for (let s = 0; s < o.length; s += 1) {
		const i = o[s];
		if (i.byteLength < n) throw new RangeError(`${i.label} is smaller than the decoder batch`);
		e.copyBufferToBuffer(t, s * n, r.arena.bufferFor(i), i.byteOffset, n);
	}
}
function gn(e, t) {
	if (!Number.isSafeInteger(t) || t <= 0 || t > e.batchCapacity) throw new RangeError(`Decoder active batch must be in [1, ${e.batchCapacity}]`);
	const r = t * e.maxTokens * ue, a = t * 2 * ue;
	let n = 0;
	const o = (c, d) => {
		const h = {
			label: c,
			byteOffset: n,
			byteLength: d
		};
		return n += d, h;
	}, s = o("tdt-readback-tokens", r), i = o("tdt-readback-token-frames", r), u = o("tdt-readback-token-durations", r), l = o("tdt-readback-metadata", a);
	return {
		activeBatchSize: t,
		tokens: s,
		tokenFrames: i,
		tokenDurations: u,
		metadata: l,
		copies: t === e.batchCapacity ? [{
			sourceByteOffset: e.tokens.byteOffset,
			destinationByteOffset: 0,
			byteLength: n
		}] : [
			{
				sourceByteOffset: e.tokens.byteOffset,
				destinationByteOffset: s.byteOffset,
				byteLength: r
			},
			{
				sourceByteOffset: e.tokenFrames.byteOffset,
				destinationByteOffset: i.byteOffset,
				byteLength: r
			},
			{
				sourceByteOffset: e.tokenDurations.byteOffset,
				destinationByteOffset: u.byteOffset,
				byteLength: r
			},
			{
				sourceByteOffset: e.metadata.byteOffset,
				destinationByteOffset: l.byteOffset,
				byteLength: t * ue
			},
			{
				sourceByteOffset: e.metadata.byteOffset + e.batchCapacity * ue,
				destinationByteOffset: l.byteOffset + t * ue,
				byteLength: t * ue
			}
		],
		readbackByteLength: n
	};
}
function Hf(e, t, r, a, n = 0) {
	if (!Number.isSafeInteger(n) || n < 0 || n % ue !== 0) throw new RangeError("Decoder readback destination base is invalid");
	for (const o of a.copies) e.copyBufferToBuffer(t, o.sourceByteOffset, r, n + o.destinationByteOffset, o.byteLength);
}
function Vf(e, t) {
	return e.index === t.index && e.windowSampleCount === t.windowSampleCount && e.logicalStartSample === t.logicalStartSample && e.logicalEndSample === t.logicalEndSample && e.sourceStartSample === t.sourceStartSample && e.sourceEndSample === t.sourceEndSample && e.readSampleCount === t.readSampleCount && e.timestampOffsetSample === t.timestampOffsetSample && e.emissionStartSample === t.emissionStartSample && e.emissionEndSample === t.emissionEndSample && e.decodeStartFrame === t.decodeStartFrame && e.decodeEndFrame === t.decodeEndFrame && e.flushFinal === t.flushFinal && e.validSampleCount === t.validSampleCount;
}
function mt(e) {
	e.throwIfAborted();
}
function Kf(e) {
	if (!Yf(e) || typeof e.type != "string") return !1;
	switch (e.type) {
		case "pcm-segment": return pr(e.segmentIndex) && pr(e.startSample) && pr(e.sampleCount) && e.sampleCount > 0 && e.file instanceof File && e.file.size === e.sampleCount * 2;
		case "pcm-end": return pr(e.totalSamples) && pr(e.outputByteLength) && e.outputByteLength === e.totalSamples * 2 && aa(e.decoderWallMs) && aa(e.decoderActiveMs) && aa(e.decoderStartedAtMs) && aa(e.decoderEndedAtMs) && e.decoderEndedAtMs >= e.decoderStartedAtMs;
		case "pcm-failed": return typeof e.message == "string";
		default: return !1;
	}
}
function Yf(e) {
	return typeof e == "object" && e !== null;
}
function pr(e) {
	return typeof e == "number" && Number.isSafeInteger(e) && e >= 0;
}
function aa(e) {
	return typeof e == "number" && Number.isFinite(e) && e >= 0;
}
const _r = Int16Array.BYTES_PER_ELEMENT;
var Xf = class {
	port;
	sampleRate = 16e3;
	segments = [];
	waiters = /* @__PURE__ */ new Set();
	available = 0;
	end;
	failure;
	disposed = !1;
	consumeTail = Promise.resolve();
	constructor(e) {
		this.port = e, e.addEventListener("message", this.handleMessage), e.start();
	}
	get availableSampleCount() {
		return this.available;
	}
	get ended() {
		return this.end !== void 0;
	}
	get sampleCount() {
		if (this.end === void 0) throw new Error("Streaming PCM sample count is unknown before EOF");
		return this.end.totalSamples;
	}
	get decoderTimings() {
		const e = this.end;
		return e === void 0 ? void 0 : {
			decoderWallMs: e.decoderWallMs,
			decoderActiveMs: e.decoderActiveMs,
			decoderStartedAtMs: e.decoderStartedAtMs,
			decoderEndedAtMs: e.decoderEndedAtMs
		};
	}
	waitForSamples(e, t) {
		return !Number.isSafeInteger(e) || e < 0 ? Promise.reject(/* @__PURE__ */ new RangeError("minimumSamples must be a non-negative safe integer")) : t?.aborted === !0 ? Promise.reject(ms(t)) : this.failure !== void 0 ? Promise.reject(this.failure) : this.available >= e || this.end !== void 0 ? Promise.resolve(this.availability()) : this.disposed ? Promise.reject(/* @__PURE__ */ new Error("Streaming PCM reader was disposed")) : new Promise((r, a) => {
			let n;
			const o = t === void 0 ? void 0 : () => {
				this.waiters.delete(n) && a(ms(t));
			};
			n = {
				minimumSamples: e,
				resolve: r,
				reject: a,
				signal: t,
				abortListener: o
			}, this.waiters.add(n), t?.addEventListener("abort", o, { once: !0 });
		});
	}
	waitForEnd(e) {
		return this.waitForSamples(Number.MAX_SAFE_INTEGER, e);
	}
	async readSamplesInto(e, t, r = 0, a = t.length - r) {
		if (Qf(e, t, r, a), this.failure !== void 0) throw this.failure;
		const n = Math.min(a, Math.max(0, this.available - e));
		if (n === 0) return 0;
		const o = this.consumeTail.then(() => this.readAvailableRange(e, t, r, n));
		return this.consumeTail = o.then(() => {}, () => {}), await o, n;
	}
	dispose(e = /* @__PURE__ */ new Error("Streaming PCM reader was disposed")) {
		this.disposed || (this.disposed = !0, this.port.removeEventListener("message", this.handleMessage), this.port.close(), this.rejectWaiters(e), this.segments.length = 0);
	}
	handleMessage = (e) => {
		if (this.disposed || this.failure !== void 0 || this.end !== void 0) return;
		const t = e.data;
		if (!Kf(t)) {
			this.fail(/* @__PURE__ */ new Error("Streaming decoder sent an invalid PCM message"));
			return;
		}
		if (t.type === "pcm-failed") {
			this.fail(new Error(t.message));
			return;
		}
		if (t.type === "pcm-segment") {
			if (t.segmentIndex !== this.segments.length || t.startSample !== this.available) {
				this.fail(/* @__PURE__ */ new Error("Streaming decoder sent non-contiguous PCM segments"));
				return;
			}
			this.segments.push(t), this.available += t.sampleCount, this.resolveWaiters();
			return;
		}
		if (t.totalSamples !== this.available || t.outputByteLength !== this.available * _r) {
			this.fail(/* @__PURE__ */ new Error("Streaming decoder EOF does not match PCM segments"));
			return;
		}
		this.end = t, this.resolveWaiters();
	};
	async readAvailableRange(e, t, r, a) {
		let n = e, o = r, s = a, i = Zf(this.segments, n);
		for (; s > 0;) {
			const u = this.segments[i];
			if (u === void 0) throw new Error("Streaming PCM segment index is incomplete");
			const l = n - u.startSample, c = u.sampleCount - l, d = Math.min(s, c);
			let h = 0;
			for (; h < d;) {
				const f = Math.min(16e4, d - h), p = (l + h) * _r, _ = new Uint8Array(await u.file.slice(p, p + f * _r).arrayBuffer());
				if (_.byteLength !== f * _r) throw new Error("Immutable PCM segment produced a short read");
				const b = new DataView(_.buffer, _.byteOffset, _.byteLength);
				for (let w = 0; w < f; w += 1) t[o + h + w] = b.getInt16(w * _r, !0) / 32768;
				h += f;
			}
			n += d, o += d, s -= d, i += 1;
		}
	}
	availability() {
		return {
			availableSamples: this.available,
			ended: this.end !== void 0
		};
	}
	resolveWaiters() {
		const e = this.availability();
		for (const t of [...this.waiters]) e.availableSamples < t.minimumSamples && !e.ended || (this.waiters.delete(t), t.abortListener !== void 0 && t.signal?.removeEventListener("abort", t.abortListener), t.resolve(e));
	}
	fail(e) {
		this.failure = e, this.rejectWaiters(e);
	}
	rejectWaiters(e) {
		for (const t of this.waiters) t.abortListener !== void 0 && t.signal?.removeEventListener("abort", t.abortListener), t.reject(e);
		this.waiters.clear();
	}
};
function Zf(e, t) {
	let r = 0, a = e.length;
	for (; r < a;) {
		const n = Math.floor((r + a) / 2), o = e[n];
		if (t < o.startSample) a = n;
		else if (t >= o.startSample + o.sampleCount) r = n + 1;
		else return n;
	}
	throw new RangeError("PCM sample is outside the available segments");
}
function Qf(e, t, r, a) {
	if (!Number.isSafeInteger(e) || e < 0) throw new RangeError("startSample must be a non-negative safe integer");
	if (!Number.isSafeInteger(r) || r < 0) throw new RangeError("targetOffset must be a non-negative safe integer");
	if (!Number.isSafeInteger(a) || a < 0) throw new RangeError("sampleCount must be a non-negative safe integer");
	if (r + a > t.length) throw new RangeError("target range exceeds the destination array");
}
function ms(e) {
	return e.reason ?? new DOMException("The operation was aborted", "AbortError");
}
const xn = Math.max(2, Math.floor(1.2 / ($ / 16e3)));
function Me(e) {
	return JSON.stringify([
		e.windowSampleCount,
		e.logicalStartSample,
		e.logicalEndSample,
		e.sourceStartSample,
		e.sourceEndSample,
		e.readSampleCount,
		e.timestampOffsetSample,
		e.emissionStartSample,
		e.emissionEndSample,
		e.decodeStartFrame,
		e.decodeEndFrame,
		e.flushFinal,
		e.validSampleCount
	]);
}
function ep(e, t, r, a) {
	if (pa(r, "totalSamples"), !Number.isSafeInteger(t) || t < 0 || t + 1 >= e.length) throw new RangeError("adjacentIndex must identify a token pair");
	const n = e[t], o = e[t + 1], s = ht(n.startSample), i = ht(o.startSample), u = s + Math.max(1, n.durationFrames), l = i;
	if (l - u < xn) return;
	const c = u * $, d = Math.min(l * $, r);
	if (!(d <= c)) return {
		adjacentIndex: t,
		startFrame: u,
		endFrame: l,
		startSample: c,
		endSample: d,
		leadNeighbor: bs(e, t, -1, a),
		tailNeighbor: bs(e, t + 1, 1, a)
	};
}
function gs(e, t, r, a) {
	if (pa(e, "totalSamples"), pa(a, "index"), !Number.isSafeInteger(t.startSample) || !Number.isSafeInteger(t.endSample) || t.startSample < 0 || t.endSample <= t.startSample || t.endSample > e) throw new RangeError("invalid seam-gap sample range");
	const n = r === "gap-start" ? t.startSample : Math.floor((t.startSample + t.endSample) / 2) - yr / 2;
	let o = Math.max(0, Math.min(n, e - yr));
	o = Math.floor(o / $) * $;
	const s = Math.min(o + yr, e), i = s - o;
	if (i <= 0) throw new RangeError("seam-repair window has no source audio");
	return {
		index: a,
		windowSampleCount: Et,
		logicalStartSample: o,
		logicalEndSample: s,
		sourceStartSample: o,
		sourceEndSample: s,
		readSampleCount: i,
		timestampOffsetSample: o,
		emissionStartSample: o,
		emissionEndSample: s,
		decodeStartFrame: 0,
		decodeEndFrame: Math.ceil(i / $),
		flushFinal: s >= e,
		validSampleCount: i
	};
}
function tp(e, t, r) {
	let a = 0, n = e.length;
	for (; a < n;) {
		const s = ht(e[a].startSample);
		if (s > t.startFrame && s < t.endFrame - 1) break;
		a += 1;
	}
	const o = [];
	for (let s = a; s < n; s += 1) {
		const i = e[s], u = ht(i.startSample);
		u > t.startFrame && u < t.endFrame - 1 && o.push(i);
	}
	for (; o.length > 0 && !it(o[0].tokenId, r);) o.shift();
	for (; o.length > 0 && en(o[0].tokenId, t.leadNeighbor.tokenId, r) && Math.abs(ht(o[0].startSample) - ht(t.leadNeighbor.startSample)) <= 6;) o.shift();
	for (; o.length > 0 && en(o.at(-1).tokenId, t.tailNeighbor.tokenId, r) && Math.abs(ht(t.tailNeighbor.startSample) - ht(o.at(-1).startSample)) <= 6;) o.pop();
	for (; o.length > 0 && (!it(o[0].tokenId, r) || Qs(o[0].tokenId, r));) o.shift();
	return o;
}
function bs(e, t, r, a) {
	let n = t;
	for (; n + r >= 0 && n + r < e.length && Qs(e[n].tokenId, a);) n += r;
	return e[n];
}
function ht(e) {
	if (pa(e, "token startSample"), e % $ !== 0) throw new RangeError("token timestamps must be encoder-frame aligned");
	return e / $;
}
function pa(e, t) {
	if (!Number.isSafeInteger(e) || e < 0) throw new RangeError(`${t} must be a non-negative safe integer`);
}
const _a = Math.fround(.008), ma = Math.fround(5e-4);
const bn = Math.fround(.3), rp = .75, ap = 65536, On = 125;
var np = class {
	histogram = new Uint32Array(ap);
	nonzeroFrameCount = 0;
	nextSample = 0;
	finished = !1;
	get nextFrameStartSample() {
		return this.nextSample;
	}
	addContiguousFrameBits(e, t) {
		this.requireAppendStart(e);
		for (const r of t) this.addRmsBits(r);
		this.advance(t.length);
	}
	addContiguousFrameRms(e, t) {
		this.requireAppendStart(e), this.addRmsBits(Tu(t)), this.advance(1);
	}
	finishReferenceHighBucket() {
		if (this.finished) throw new Error("Adaptive speech RMS accumulator is already finished");
		if (this.finished = !0, this.nonzeroFrameCount === 0) return {
			histogram: this.histogram,
			nonzeroFrameCount: 0,
			highBits: 0,
			indexWithinHighBucket: 0
		};
		const e = Math.min(this.nonzeroFrameCount - 1, Math.floor(this.nonzeroFrameCount * rp));
		let t = 0, r = 0;
		for (; r < this.histogram.length && (t += this.histogram[r], !(t > e)); r += 1);
		const a = e - (t - this.histogram[r]);
		return {
			histogram: this.histogram,
			nonzeroFrameCount: this.nonzeroFrameCount,
			highBits: r,
			indexWithinHighBucket: a
		};
	}
	addRmsBits(e) {
		if (!Number.isSafeInteger(e) || e < 0 || e > 4294967295 || (e & 2147483648) !== 0 || (e & 2139095040) === 2139095040) throw new RangeError("RMS bits must encode a non-negative finite Float32 value");
		if (e === 0) return;
		const t = e >>> 16;
		this.histogram[t] = this.histogram[t] + 1, this.nonzeroFrameCount += 1;
	}
	requireAppendStart(e) {
		if (this.finished) throw new Error("Adaptive speech RMS accumulator is already finished");
		if (!Number.isSafeInteger(e) || e !== this.nextSample) throw new RangeError(`Adaptive RMS frames must continue at sample ${this.nextSample}`);
	}
	advance(e) {
		const t = this.nextSample + e * $;
		if (!Number.isSafeInteger(t)) throw new RangeError("Adaptive RMS sample position is unsafe");
		this.nextSample = t;
	}
};
function op(e) {
	if (!Number.isFinite(e) || e < 0) throw new RangeError("referenceRms must be non-negative and finite");
	return Math.min(_a, Math.max(ma, Math.fround(e * bn)));
}
async function ws(e, t) {
	const r = On * $, a = new Float32Array(r);
	let n = e.sampleCount;
	for (; n > 0;) {
		Un(t);
		const o = Math.max(0, n - r), s = n - o;
		await Nn(e, o, a, s);
		for (let i = s; i > 0;) {
			const u = Math.max(0, i - $);
			if (Fn(a, i - u, u) >= ma) return o + i;
			i = u;
		}
		n = o;
	}
	return e.sampleCount;
}
async function ys(e, t, r) {
	const a = Math.floor(e.sampleCount / $) * $;
	if (t.nextFrameStartSample > a) throw new RangeError("Adaptive RMS accumulator extends past the complete audio frames");
	await $u(e, r, (s, i) => {
		t.addContiguousFrameRms(i, s);
	}, t.nextFrameStartSample);
	const n = t.finishReferenceHighBucket();
	if (n.nonzeroFrameCount === 0) return _a;
	const o = ip(n.highBits);
	return o !== void 0 ? o : op(await sp(e, n, r));
}
async function sp(e, t, r) {
	const { histogram: a, highBits: n, indexWithinHighBucket: o } = t;
	a.fill(0), await $u(e, r, (u) => {
		if (u === 0) return;
		const l = Tu(u);
		if (l >>> 16 === n) {
			const c = l & 65535;
			a[c] = a[c] + 1;
		}
	});
	let s = 0, i = 0;
	for (; i < a.length && (s += a[i], !(s > o)); i += 1);
	return wn(n << 16 | i);
}
function ip(e) {
	const t = wn(e << 16);
	if (Math.fround(t * bn) >= _a) return _a;
	const r = wn(e << 16 | 65535);
	if (Math.fround(r * bn) <= ma) return ma;
}
async function up(e, t, r, a, n) {
	if (lp(t, r, e.sampleCount), !Number.isFinite(a) || a < 0) throw new RangeError("threshold must be non-negative and finite");
	const o = On * $, s = new Float32Array(o);
	let i = 0, u = t;
	for (; u + $ <= r;) {
		Un(n);
		const l = Math.floor((r - u) / $) * $, c = Math.min(o, l);
		await Nn(e, u, s, c);
		for (let d = 0; d < c; d += $) Fn(s, $, d) > a && (i += 1);
		u += c;
	}
	return i * ($ / 16e3);
}
function Fn(e, t, r = 0) {
	let a = Math.fround(0);
	for (let n = r; n < r + t; n += 1) {
		const o = e[n];
		a = Math.fround(a + Math.fround(o * o));
	}
	return Math.fround(Math.sqrt(Math.fround(a / t)));
}
async function $u(e, t, r, a = 0) {
	const n = On * $, o = new Float32Array(n), s = Math.floor(e.sampleCount / $) * $;
	if (!Number.isSafeInteger(a) || a < 0 || a > s || a % $ !== 0) throw new RangeError("RMS scan start must be a complete-frame sample boundary");
	for (let i = a; i < s; i += n) {
		Un(t);
		const u = Math.min(n, s - i);
		await Nn(e, i, o, u);
		for (let l = 0; l < u; l += $) r(Fn(o, $, l), i + l);
	}
}
const Ru = /* @__PURE__ */ new ArrayBuffer(4), Bu = new Float32Array(Ru), Au = new Uint32Array(Ru);
function Tu(e) {
	return Bu[0] = e, Au[0];
}
function wn(e) {
	return Au[0] = e >>> 0, Bu[0];
}
async function Nn(e, t, r, a) {
	const n = await e.readSamplesInto(t, r, 0, a);
	if (n !== a) throw new RangeError(`PCM reader wrote ${n} samples for a ${a}-sample request`);
}
function lp(e, t, r) {
	if (!Number.isSafeInteger(e) || !Number.isSafeInteger(t) || e < 0 || t < e || t > r) throw new RangeError("invalid PCM sample range");
}
function Un(e) {
	e?.throwIfAborted();
}
function cp(e) {
	if (!yn(e) || typeof e.type != "string") return !1;
	switch (e.type) {
		case "initialize": return Ce(e.requestId) && typeof e.reportProgress == "boolean" && dp(e.modelSource) && yn(e.configuration) && pp(e.configuration, [
			"pianissimoSv",
			"fp16ModelUrl",
			"fp32ModelUrl",
			"wasmUrl"
		]) && (e.configuration.pianissimoSv === void 0 || e.configuration.pianissimoSv === !0) && typeof e.configuration.fp16ModelUrl == "string" && typeof e.configuration.fp32ModelUrl == "string" && typeof e.configuration.wasmUrl == "string";
		case "transcribe": return Ce(e.jobId) && e.audio instanceof Blob && hp(e.audioDecoding) && typeof e.reportProgress == "boolean" && typeof e.reportPartialResults == "boolean" && typeof e.reportPacedTranscriptBoundary == "boolean" && (!e.reportPacedTranscriptBoundary || e.reportPartialResults);
		case "prepare-stream": return Ce(e.jobId) && e.port instanceof MessagePort && Ce(e.inputByteLength) && (e.estimatedSampleCount === null || Ce(e.estimatedSampleCount));
		case "transcribe-stream": return Ce(e.jobId) && typeof e.reportProgress == "boolean" && typeof e.reportPartialResults == "boolean" && typeof e.reportPacedTranscriptBoundary == "boolean" && (!e.reportPacedTranscriptBoundary || e.reportPartialResults);
		case "discard-stream": return Ce(e.jobId);
		case "cancel": return Ce(e.jobId);
		case "cancel-initialization": return Ce(e.requestId);
		default: return !1;
	}
}
function dp(e) {
	return e === "cache-only" || e === "cache-or-network";
}
function hp(e) {
	return yn(e) && typeof e.applied == "boolean" && mr(e.wallMs) && mr(e.activeMs) && Ce(e.inputByteLength) && Ce(e.outputByteLength) && mr(e.overlapMs) && mr(e.pcmWaitMs) && mr(e.pcmStarvationMs) && Ce(e.pcmStarvationCount);
}
function fp(e, t = "INTERNAL_ERROR") {
	if (e instanceof Error) {
		const r = e;
		return {
			name: e.name,
			message: e.message,
			code: typeof r.code == "string" ? r.code : t,
			...e.stack === void 0 ? {} : { stack: e.stack }
		};
	}
	return {
		name: "Error",
		message: String(e),
		code: t
	};
}
function yn(e) {
	return typeof e == "object" && e !== null;
}
function pp(e, t) {
	const r = new Set(t);
	return Object.keys(e).every((a) => r.has(a));
}
function Ce(e) {
	return typeof e == "number" && Number.isSafeInteger(e) && e >= 0;
}
function mr(e) {
	return typeof e == "number" && Number.isFinite(e) && e >= 0;
}
function Ss(e, t, r) {
	if (!Number.isFinite(t) || t <= 0) throw new RangeError("sampleRate must be a positive finite number");
	const a = e.map((c) => c.tokenId), n = r.decodeTokenIds(a), o = e.map((c) => ({
		tokenId: c.tokenId,
		startSeconds: c.startSample / t,
		endSeconds: c.endSample / t
	})), s = [];
	let i;
	for (let c = 0; c < e.length; c += 1) {
		const d = e[c], h = r.tokenPiece(e[c].tokenId);
		mp(h) || (i === void 0 || h === void 0 || _p(h) ? (i !== void 0 && s.push(i), i = {
			startIndex: c,
			endIndex: c + 1,
			startSample: d.startSample,
			endSample: d.endSample
		}) : i = {
			...i,
			endIndex: c + 1,
			endSample: Math.max(i.endSample, d.endSample)
		});
	}
	i !== void 0 && s.push(i);
	const u = n.trim(), l = u.length === 0 ? [] : u.split(/\s+/u);
	return {
		text: n,
		tokens: o,
		words: l.length === s.length ? s.map((c, d) => Es(l[d], c, t)) : s.flatMap((c) => {
			const d = r.decodeTokenIds(e.slice(c.startIndex, c.endIndex).map((h) => h.tokenId)).trim();
			return d.length === 0 ? [] : [Es(d, c, t)];
		})
	};
}
function Es(e, t, r) {
	return {
		text: e,
		startSeconds: t.startSample / r,
		endSeconds: t.endSample / r
	};
}
function _p(e) {
	return e.startsWith("▁") || e.startsWith(" ");
}
function mp(e) {
	return e === "<unk>" || e === "<pad>" || e === "<blank>";
}
const gp = .999999;
var vs = class {
	#e;
	#t = /* @__PURE__ */ new Map();
	#o = 0;
	#r;
	#a = 0;
	#n;
	#u;
	#s;
	#h = !0;
	#f = 0;
	#c = 0;
	#d = !1;
	constructor(e) {
		const { totalPrimaryWindows: t, batchCapacity: r, primaryWindowsSealed: a = !0 } = e;
		Wt(t, "totalPrimaryWindows"), Lr(r, "batchCapacity"), this.#e = r, this.#r = t, this.#n = a, this.#u = Ha(t, r), this.#s = this.#_(t);
	}
	get fraction() {
		return this.#i();
	}
	get isFinished() {
		return this.#d;
	}
	get totalPrimaryWindowEstimate() {
		return this.#r;
	}
	get primaryWindowsSealed() {
		return this.#n;
	}
	extendPrimaryWindowEstimate(e) {
		if (this.#l(), this.#n) throw new Error("Primary transcription progress is already sealed");
		if (Wt(e, "totalPrimaryWindows"), e < this.#r) throw new RangeError("Provisional primary-window progress can only grow");
		return this.#p(e), this.#i();
	}
	sealPrimaryWindows(e) {
		if (this.#l(), this.#n) throw new Error("Primary transcription progress is already sealed");
		return Wt(e, "totalPrimaryWindows"), this.#p(e), this.#n = !0, this.#i();
	}
	setEstimatedRepairWaves(e) {
		if (this.#l(), !this.#n) throw new Error("Cannot resolve repair progress before primary work is sealed");
		let t = 0;
		for (const r of e) {
			if (!Number.isFinite(r) || r < 0) throw new RangeError("Estimated repair rows must be finite and non-negative");
			t += ks(r, this.#e);
		}
		return this.#h = !1, this.#s = t, this.#i();
	}
	beginGraph(e) {
		this.#l();
		const { primaryRows: t, repairRows: r } = e;
		Wt(t, "primaryRows"), Wt(r, "repairRows");
		const a = t + r;
		if (a < 1 || a > this.#e) throw new RangeError("Physical graph rows must fit the fixed batch capacity");
		if (r > 0 && !this.#n) throw new Error("Cannot begin repair work before primary progress is sealed");
		if (t > 0) {
			const i = this.#a + t;
			if (i > this.#r) throw new RangeError("Physical primary graph exceeds the planned primary work");
			this.#a = i, this.#u = Ha(this.#r - this.#a, this.#e);
		}
		r > 0 && (this.#h = !1, this.#s = Math.max(0, this.#s - Lt(r)));
		const n = this.#o;
		this.#o += 1;
		const o = {
			weight: Lt(a),
			fraction: 0,
			completedWorkUnits: 0,
			totalWorkUnits: void 0
		};
		this.#t.set(n, o);
		let s = !1;
		return {
			update: (i, u) => {
				if (s) throw new Error("Cannot update completed transcription graph progress");
				if (Lr(u, "totalWorkUnits"), Lr(i, "completedWorkUnits"), i > u || i <= o.completedWorkUnits || o.totalWorkUnits !== void 0 && u !== o.totalWorkUnits) throw new RangeError("Physical graph progress must be contiguous and monotonic");
				return o.completedWorkUnits = i, o.totalWorkUnits = u, o.fraction = i / u, this.#i();
			},
			complete: () => s ? this.#i() : (s = !0, this.#t.delete(n), this.#f += o.weight, this.#i())
		};
	}
	finish() {
		if (this.#l(), !this.#n) throw new Error("Cannot finish transcription progress before primary work is sealed");
		if (this.#t.size !== 0) throw new Error("Cannot finish transcription progress with a graph in flight");
		if (this.#u !== 0) throw new Error("Cannot finish transcription progress before all primary graphs");
		if (this.#s !== 0) throw new Error("Cannot finish transcription progress before repair is resolved");
		return this.#c = 1, this.#d = !0, 1;
	}
	#i() {
		if (this.#d) return 1;
		let e = 0, t = 0;
		for (const o of this.#t.values()) e += o.weight * o.fraction, t += o.weight * (1 - o.fraction);
		const r = this.#f + e, a = r + t + this.#u + this.#s, n = a > 0 ? r / a : 0;
		return this.#c = Math.max(this.#c, Math.min(gp, n)), this.#c;
	}
	#l() {
		if (this.#d) throw new Error("Transcription progress is already finished");
	}
	#p(e) {
		if (e < this.#a) throw new RangeError("Primary-window total cannot be below registered physical rows");
		this.#r = e, this.#u = Ha(e - this.#a, this.#e), this.#h && (this.#s = this.#_(e));
	}
	#_(e) {
		return e > 1 ? 2 * ks(Math.min(32, Math.max(1, e / this.#e)), this.#e) : 0;
	}
};
function Lt(e) {
	if (!Number.isFinite(e) || e <= 0) throw new RangeError("Graph rows must be finite and positive");
	return e + 2;
}
function Ha(e, t) {
	if (Wt(e, "rows"), Lr(t, "batchCapacity"), e === 0) return 0;
	const r = Math.floor(e / t), a = e % t;
	return r * Lt(t) + (a === 0 ? 0 : Lt(a));
}
function ks(e, t) {
	if (!Number.isFinite(e) || e < 0) throw new RangeError("Estimated graph rows must be finite and non-negative");
	if (Lr(t, "batchCapacity"), e === 0) return 0;
	if (e < 1) return e * Lt(1);
	const r = Math.floor(e / t), a = e - r * t;
	return r * Lt(t) + (a === 0 ? 0 : Lt(a));
}
function Wt(e, t) {
	if (!Number.isSafeInteger(e) || e < 0) throw new RangeError(`${t} must be a non-negative safe integer`);
}
function Lr(e, t) {
	if (!Number.isSafeInteger(e) || e <= 0) throw new RangeError(`${t} must be a positive safe integer`);
}
var bp = class {
	postMessage;
	engineFactory;
	now;
	engine;
	initialization;
	active;
	preparedStream;
	initializationStartedAtMs;
	initializationEndedAtMs;
	constructor(e) {
		this.postMessage = e.postMessage, this.engineFactory = e.engineFactory, this.now = e.now ?? yp;
	}
	async handleMessage(e) {
		if (!cp(e)) {
			this.postRuntimeError(new Ee("INVALID_MESSAGE", "Worker received an invalid Parakeet protocol message"));
			return;
		}
		switch (e.type) {
			case "initialize":
				await this.initialize(e);
				return;
			case "transcribe":
				await this.transcribe(e.jobId, e.audio, e.audioDecoding, e.reportProgress, e.reportPartialResults, e.reportPacedTranscriptBoundary);
				return;
			case "prepare-stream":
				this.prepareStream(e.jobId, e.port, e.inputByteLength, e.estimatedSampleCount);
				return;
			case "transcribe-stream":
				await this.transcribeStream(e.jobId, e.reportProgress, e.reportPartialResults, e.reportPacedTranscriptBoundary);
				return;
			case "discard-stream":
				this.discardStream(e.jobId);
				return;
			case "cancel-initialization":
				this.cancelInitialization(e.requestId);
				return;
			case "cancel":
				this.cancel(e.jobId);
				return;
		}
	}
	async initialize(e) {
		if (this.engine !== void 0 || this.initialization !== void 0) {
			this.postRuntimeError(new Ee("ALREADY_INITIALIZED", "Parakeet worker is already initialized or loading"), { requestId: e.requestId });
			return;
		}
		const t = {
			requestId: e.requestId,
			controller: new AbortController()
		};
		this.initialization = t, this.initializationStartedAtMs = Ka();
		try {
			const r = await this.engineFactory(e.configuration, {
				modelSource: e.modelSource,
				signal: t.controller.signal,
				...e.reportProgress ? { onProgress: (n) => {
					this.initialization === t && this.postMessage({
						type: "load-progress",
						requestId: e.requestId,
						progress: n
					});
				} } : {}
			});
			let a = !1;
			try {
				t.controller.signal.throwIfAborted(), Ps(r.preferredBatchSize), Ps(r.maxInFlightBatches);
				const n = r.diagnostics.fbankHopSamples;
				if (n !== 160) throw new Ee("ENGINE_TIMELINE_MISMATCH", `Engine reported FBank hop ${String(n)}; expected ${String(160)}`);
				this.engine = r, a = !0, this.postMessage({
					type: "ready",
					requestId: e.requestId,
					diagnostics: Object.freeze({
						...r.diagnostics,
						windowSeconds: 15,
						windowSamples: Et,
						primaryVisibleSamples: st,
						primaryContextSamples: Fr,
						windowStrideSamples: jt,
						overlapSeconds: 2,
						overlapSamples: zt,
						repairVisibleSamples: yr,
						seamGapRepairMinFrames: xn,
						seamGapRepairMaxProbes: 32,
						seamGapRepairMaxRounds: 3,
						fbankHopSamples: 160,
						encoderFrameSamples: $
					})
				});
			} finally {
				a || await r.dispose();
			}
		} catch (r) {
			t.controller.signal.aborted ? this.postMessage({
				type: "initialization-cancelled",
				requestId: e.requestId
			}) : this.postRuntimeError(r, { requestId: e.requestId });
		} finally {
			this.initializationEndedAtMs = Ka(), this.initialization === t && (this.initialization = void 0);
		}
	}
	cancelInitialization(e) {
		const t = this.initialization;
		t?.requestId === e && t.controller.abort(new DOMException("Parakeet model loading was cancelled", "AbortError"));
	}
	prepareStream(e, t, r, a) {
		if (this.preparedStream !== void 0 || this.active !== void 0) {
			t.close(), this.postRuntimeError(new Ee("BUSY", "Parakeet worker already has a prepared audio stream"), { jobId: e });
			return;
		}
		const n = {
			jobId: e,
			reader: new Xf(t),
			inputByteLength: r,
			estimatedSampleCount: a,
			failure: void 0,
			failureReported: !1
		};
		this.preparedStream = n, n.reader.waitForEnd().catch((o) => {
			n.failure = o, this.preparedStream === n && this.active === void 0 && !n.failureReported && (n.failureReported = !0, this.postRuntimeError(o, { jobId: e }));
		});
	}
	discardStream(e) {
		const t = this.preparedStream;
		t?.jobId !== e || this.active?.jobId === e || this.releasePreparedStream(t);
	}
	releasePreparedStream(e) {
		this.preparedStream === e && (this.preparedStream = void 0), e.reader.dispose();
	}
	async transcribeStream(e, t, r, a) {
		const n = this.preparedStream;
		if (n?.jobId !== e) {
			this.postRuntimeError(new Ee("AUDIO_STREAM_NOT_PREPARED", "Parakeet streaming audio was not prepared"), { jobId: e });
			return;
		}
		if (n.failure !== void 0) {
			n.failureReported || (n.failureReported = !0, this.postRuntimeError(n.failure, { jobId: e })), this.releasePreparedStream(n);
			return;
		}
		if (this.engine === void 0) {
			this.postRuntimeError(new Ee("ENGINE_NOT_INITIALIZED", "Parakeet inference engine is not initialized"), { jobId: e }), this.releasePreparedStream(n);
			return;
		}
		if (this.active !== void 0) {
			this.postRuntimeError(new Ee("BUSY", `Transcription job ${this.active.jobId} is already running`), { jobId: e }), this.releasePreparedStream(n);
			return;
		}
		const o = new AbortController(), s = {
			jobId: e,
			controller: o
		};
		this.active = s;
		try {
			await this.runStreamingTranscription(e, n, o.signal, this.engine, t, r, a);
		} catch (i) {
			o.signal.aborted || $s(i) ? this.postMessage({
				type: "cancelled",
				jobId: e
			}) : n.failureReported || (n.failureReported = !0, this.postRuntimeError(i, { jobId: e }));
		} finally {
			this.active === s && (this.active = void 0), this.releasePreparedStream(n);
		}
	}
	async transcribe(e, t, r, a, n, o) {
		if (this.engine === void 0) {
			this.postRuntimeError(new Ee("ENGINE_NOT_INITIALIZED", "Parakeet inference engine is not initialized"), { jobId: e });
			return;
		}
		if (this.active !== void 0) {
			this.postRuntimeError(new Ee("BUSY", `Transcription job ${this.active.jobId} is already running`), { jobId: e });
			return;
		}
		const s = new AbortController(), i = {
			jobId: e,
			controller: s
		};
		this.active = i;
		try {
			await this.runTranscription(e, t, r, s.signal, this.engine, a, n, o);
		} catch (u) {
			s.signal.aborted || $s(u) ? this.postMessage({
				type: "cancelled",
				jobId: e
			}) : this.postRuntimeError(u, { jobId: e });
		} finally {
			this.active === i && (this.active = void 0);
		}
	}
	async runStreamingTranscription(e, t, r, a, n, o, s) {
		await this.runTranscription(e, new Blob(), {
			applied: !0,
			wallMs: 0,
			activeMs: 0,
			inputByteLength: t.inputByteLength,
			outputByteLength: 0,
			overlapMs: 0,
			pcmWaitMs: 0,
			pcmStarvationMs: 0,
			pcmStarvationCount: 0
		}, r, a, n, o, s, t);
	}
	async runTranscription(e, t, r, a, n, o, s, i, u) {
		const l = this.now(), c = Ka(), d = () => j(this.now(), l);
		let h = 0, f = 0, p = 0, _ = 0, b = 0, w = 0, g = 0, y = 0, B = 0, k = 0, O = 0, A = 0, P = 0, F = 0, pe = 0, H = 0, G = 0, v = 0, V = 0, ce = 0, _e = 0, q = 0;
		const U = [];
		let we = 0, X = 0, Be = 0, ae = 0, ye = 0;
		const Te = (m) => {
			o && this.postMessage({
				type: "progress",
				jobId: e,
				progress: m
			});
		};
		o && Te({
			phase: "transcribing",
			fraction: 0,
			metrics: Va({
				audioDecoding: r,
				audioDurationSeconds: 0,
				processedAudioSeconds: g,
				elapsedMs: d(),
				audioReadMs: h,
				inferenceMs: f,
				frontendMs: p,
				encoderMs: _,
				decoderMs: b,
				completedWindows: w,
				totalWindows: 0,
				repairGapProbes: y,
				repairWindowDecodes: B,
				repairRounds: k,
				recoveredTokens: O
			})
		}), qe(a), await n.beginTranscription(), qe(a);
		const nr = this.now(), oe = u === void 0 ? await qu.open(t) : u.reader;
		h += j(this.now(), nr), qe(a);
		const Wn = () => {
			if (u === void 0) return r;
			const m = u.reader.decoderTimings;
			if (m === void 0) throw new Ee("AUDIO_STREAM_INCOMPLETE", "Streaming decoder completed without final timing metadata");
			const S = Rs(m.decoderStartedAtMs, m.decoderEndedAtMs, this.initializationStartedAtMs, this.initializationEndedAtMs), E = Rs(m.decoderStartedAtMs, m.decoderEndedAtMs, c, m.decoderEndedAtMs);
			return {
				applied: !0,
				wallMs: m.decoderWallMs,
				activeMs: m.decoderActiveMs,
				inputByteLength: u.inputByteLength,
				outputByteLength: u.reader.sampleCount * Int16Array.BYTES_PER_ELEMENT,
				overlapMs: Math.min(m.decoderWallMs, S + E),
				pcmWaitMs: Be,
				pcmStarvationMs: ae,
				pcmStarvationCount: ye
			};
		};
		let or = [], Pe = 0, Qe = 0, Wr = Number.MAX_SAFE_INTEGER, ee;
		if (u === void 0) {
			const m = this.now(), S = await ws(oe, a);
			A = j(this.now(), m), h += A, qe(a), or = Zs(oe.sampleCount, S), Pe = or.length, Wr = Pe, Qe = oe.sampleCount / oe.sampleRate, ee = o ? new vs({
				totalPrimaryWindows: Pe,
				batchCapacity: n.preferredBatchSize
			}) : void 0;
		} else o && (ee = new vs({
			totalPrimaryWindows: u.estimatedSampleCount === null || u.estimatedSampleCount === 0 ? 0 : 1 + Math.max(0, Math.ceil((u.estimatedSampleCount - st) / jt)),
			batchCapacity: n.preferredBatchSize,
			primaryWindowsSealed: !1
		}));
		let ba = -1;
		const Lu = () => Va({
			audioDecoding: r,
			audioDurationSeconds: Qe,
			processedAudioSeconds: g,
			elapsedMs: d(),
			audioReadMs: h,
			inferenceMs: f,
			frontendMs: p,
			encoderMs: _,
			decoderMs: b,
			completedWindows: w,
			totalWindows: Pe,
			repairGapProbes: y,
			repairWindowDecodes: B,
			repairRounds: k,
			recoveredTokens: O
		}), de = (m = !1) => {
			if (!o || ee === void 0) return;
			const S = ee.fraction;
			!m && S <= ba || (ba = Math.max(ba, S), Te({
				phase: "transcribing",
				fraction: S,
				metrics: Lu()
			}));
		};
		de(!0);
		const Gr = new kc({ tokenPiece: (m) => n.tokenPiece(m) }), Gn = (m, S, E) => {
			const L = Ss(m, oe.sampleRate, n);
			q += 1, this.postMessage({
				type: "partial-result",
				jobId: e,
				snapshot: {
					revision: q,
					...L,
					audioDurationSeconds: Qe,
					processedAudioSeconds: S
				}
			}), ce += j(this.now(), E);
		}, qr = new np();
		let qn = u === void 0 ? Math.floor(oe.sampleCount / $) * $ : Number.MAX_SAFE_INTEGER, wa = Pe, ya;
		const Dr = /* @__PURE__ */ new Map(), sr = /* @__PURE__ */ new Set(), Sa = /* @__PURE__ */ new Map(), Ea = /* @__PURE__ */ new Set(), Dn = /* @__PURE__ */ new Map(), zr = (m, S) => {
			const E = this.now(), L = m.map((D) => ({
				probe: D,
				plan: gs(oe.sampleCount, D.gap, S, wa++)
			})).sort((D, I) => D.plan.sourceStartSample - I.plan.sourceStartSample || D.probe.id - I.probe.id);
			return v += j(this.now(), E), L;
		}, zn = (m, S) => m.map((E, L) => ({
			probe: E,
			plan: gs(oe.sampleCount, E.gap, S, wa + L)
		})), Mu = (m) => {
			let S = 0, E = 0, L = 0, D = 0;
			for (const z of m) {
				if (z.index < Wr) {
					S += 1;
					continue;
				}
				const C = Sa.get(Me(z));
				C === "final-primary" ? L += 1 : C === "cross-round" ? D += 1 : E += 1;
			}
			const I = E + L + D;
			return {
				batchClass: S === 0 ? "repair" : I === 0 ? "primary" : "mixed",
				activeRows: m.length,
				primaryRows: S,
				repairRows: I,
				officialRepairRows: E,
				finalPrimaryPrefetchRows: L,
				crossRoundPrefetchRows: D
			};
		}, Cu = (m) => {
			if (m.index >= Wr) return;
			const S = qr.nextFrameStartSample, E = Math.min(m.sourceEndSample, qn);
			if (S < m.sourceStartSample || S + $ > E) return;
			const L = Math.floor((E - S) / $);
			return {
				sampleOffset: S - m.sourceStartSample,
				frameCount: L
			};
		}, Ct = [];
		let va = 0, ka;
		const jn = () => {
			const m = this.now();
			return va -= 1, ka = Math.max(ka ?? m, m), m;
		}, Hn = async (m) => {
			const { decodedBatch: S, completedAt: E } = await m.result, L = j(E, m.submissionStartedAt);
			if (qe(a), S.length !== m.batch.length) throw new Ee("ENGINE_BATCH_RESULT_MISMATCH", `Parakeet engine returned ${S.length} results for a batch of ${m.batch.length} windows`);
			let D = 0, I = 0, z = 0;
			for (const C of S) {
				const M = Ut(C.timings?.frontendMs), W = Ut(C.timings?.encoderMs), se = Ut(C.timings?.decoderMs);
				I += M, z += W + se, D += M + W + se;
			}
			f += D === 0 ? L : D, m.retainTimelineRecord && U.push({
				submissionIndex: m.submissionIndex,
				...m.rows,
				preparationStartedOffsetMs: j(m.preparationStartedAt, l),
				submissionStartedOffsetMs: j(m.submissionStartedAt, l),
				completionOffsetMs: j(E, l),
				preparationMs: j(m.submissionStartedAt, m.preparationStartedAt),
				submissionToCompletionMs: L,
				frontendMs: I,
				gpuIntervalMs: z
			}), m.progress?.complete(), de();
			for (let C = 0; C < m.batch.length; C += 1) {
				const M = S[C];
				p += Ut(M.timings?.frontendMs), _ += Ut(M.timings?.encoderMs), b += Ut(M.timings?.decoderMs);
				const W = {
					window: m.batch[C],
					decoded: M
				};
				m.executedWindows.push(W), m.onWindow?.(W);
			}
			m.onBatch?.();
		}, Iu = async () => {
			for (; Ct.length > 0;) await Hn(Ct.shift());
		}, Vn = async () => {
			await Promise.all(Ct.splice(0).map(async (m) => {
				try {
					await m.result;
				} catch {}
			}));
		}, It = async (m, S, E, L = !0) => {
			const D = [];
			try {
				for (let I = 0; I < m.length; I += n.preferredBatchSize) {
					const z = m.slice(I, I + n.preferredBatchSize), C = this.now(), M = z[0].windowSampleCount, W = n.prepareWindowBatch(z.length, M);
					if (W.samples.length !== M) throw new Ee("ENGINE_INPUT_STORAGE_MISMATCH", `Engine prepared ${W.samples.length} samples for a ${M}-sample reusable window`);
					const se = [];
					try {
						for (let K = 0; K < z.length; K += 1) {
							qe(a);
							const me = z[K], Pt = W.samples;
							me.readSampleCount < M && Pt.fill(0, me.readSampleCount);
							const Wu = this.now(), eo = await oe.readSamplesInto(me.sourceStartSample, Pt, 0, me.readSampleCount);
							if (eo !== me.readSampleCount) throw new RangeError(`PCM reader wrote ${eo} samples for a ${me.readSampleCount}-sample request`);
							h += j(this.now(), Wu), qe(a);
							const jr = Cu(me), Hr = W.commit(me, K, jr);
							if (jr !== void 0 && Hr !== void 0) {
								if (!(Hr instanceof Uint32Array) || Hr.length !== jr.frameCount) throw new Ee("ENGINE_RMS_RESULT_MISMATCH", `Parakeet engine returned an invalid RMS result for window ${me.index}`);
								qr.addContiguousFrameBits(me.sourceStartSample + jr.sampleOffset, Hr);
							}
							se.push({
								...me,
								samples: Pt
							});
						}
						await W.finish();
					} catch (K) {
						try {
							await W.abort();
						} catch (me) {
							throw new AggregateError([K, me], "Prepared FBank batch failed and could not be aborted");
						}
						throw K;
					}
					const Ne = X;
					X += 1;
					const Ue = Mu(z), $e = ee?.beginGraph({
						primaryRows: Ue.primaryRows,
						repairRows: Ue.repairRows
					});
					de();
					const We = Ne < 11;
					We || (we += 1);
					const he = this.now();
					let kt = 0, Y;
					const ne = o ? (K) => {
						if (!Number.isSafeInteger(K.completedWorkUnits) || !Number.isSafeInteger(K.totalWorkUnits) || K.totalWorkUnits < 1 || K.completedWorkUnits < 1 || K.completedWorkUnits > K.totalWorkUnits || K.completedWorkUnits <= kt || Y !== void 0 && K.totalWorkUnits !== Y) throw new Ee("ENGINE_PROGRESS_MISMATCH", "Parakeet engine returned invalid batch execution progress");
						Y = K.totalWorkUnits, kt = K.completedWorkUnits, $e?.update(K.completedWorkUnits, K.totalWorkUnits), de();
					} : void 0, fe = n.transcribeWindows(se, a, ne);
					va += 1;
					const Se = {
						batch: se,
						rows: Ue,
						progress: $e,
						submissionIndex: Ne,
						retainTimelineRecord: We,
						preparationStartedAt: C,
						submissionStartedAt: he,
						result: fe.then((K) => ({
							decodedBatch: K,
							completedAt: jn()
						}), (K) => {
							throw jn(), K;
						}),
						executedWindows: D,
						onWindow: S,
						onBatch: E
					};
					Ct.push(Se), Ct.length >= n.maxInFlightBatches && await Hn(Ct.shift());
				}
				L && await Iu();
			} catch (I) {
				throw await Vn(), I;
			}
			return D;
		}, Je = (m) => {
			const S = /* @__PURE__ */ new Map();
			for (const { plan: E } of m) {
				const L = Me(E);
				!Dr.has(L) && !S.has(L) && S.set(L, E);
			}
			return [...S.values()].sort((E, L) => E.sourceStartSample - L.sourceStartSample || E.index - L.index);
		}, Kn = async (m) => {
			const S = Je(m);
			if (S.length === 0) return;
			const E = await It(S);
			B += E.length;
			for (const { window: L, decoded: D } of E) Dr.set(Me(L), D.tokens);
		}, Yn = (m) => {
			const S = this.now(), E = /* @__PURE__ */ new Map();
			for (const { probe: L, plan: D } of m) {
				const I = Me(D), z = Dr.get(I);
				if (z === void 0) throw new Ee("ENGINE_REPAIR_RESULT_MISMATCH", `Missing repair result for window ${D.index}`);
				sr.has(I) && Ea.add(I), E.set(L.id, tp(z, L.gap, (C) => n.tokenPiece(C)));
			}
			return V += j(this.now(), S), E;
		}, Pa = async (m, S) => {
			const E = `${m.startSample}:${m.endSample}`, L = Dn.get(E);
			if (L !== void 0) return L;
			const D = this.now(), I = await up(oe, m.startSample, m.endSample, S, a), z = j(this.now(), D);
			return h += z, F += z, Dn.set(E, I), I;
		}, $a = (m, S) => ep(m, S, oe.sampleCount, (E) => n.tokenPiece(E)), ir = ({ window: m, decoded: S }) => {
			const E = this.now();
			Gr.append({
				index: m.index,
				startSample: m.logicalStartSample,
				endSample: m.logicalEndSample,
				tokens: S.tokens
			}), pe += j(this.now(), E), w += 1, g = m.logicalEndSample / oe.sampleRate;
		}, ur = () => {
			if (!(!o && !s)) {
				if (u !== void 0 && (Qe = u.reader.availableSampleCount / oe.sampleRate), s) {
					const m = this.now();
					Gn(Gr.snapshot().tokens, g, m);
				}
				de(!0);
			}
		};
		let lr = or;
		if (u !== void 0) try {
			const m = u.reader, S = new yc(), E = [], L = () => {
				if (ee === void 0) return;
				const C = S.plannedWindowCount, M = ee.totalPrimaryWindowEstimate, W = !m.ended && C >= M, se = Math.max(M, C + (W ? n.preferredBatchSize : 0));
				se !== M && (ee.extendPrimaryWindowEstimate(se), de());
			};
			for (; !m.ended;) {
				for (E.push(...S.takeStablePrefix(m.availableSampleCount)); E.length >= n.preferredBatchSize;) {
					const se = E.splice(0, n.preferredBatchSize);
					L(), await It(se, ir, ur, !1);
				}
				if (m.ended) break;
				const C = (S.plannedWindowCount + (n.preferredBatchSize - E.length) - 1) * jt + st + 1, M = this.now();
				await m.waitForSamples(C, a);
				const W = this.now();
				if (Be += j(W, M), va === 0) {
					const se = j(W, Math.max(M, ka ?? M));
					se > 0 && (ae += se, ye += 1);
				}
				qe(a);
			}
			for (E.push(...S.takeStablePrefix(m.availableSampleCount)); E.length >= n.preferredBatchSize;) {
				const C = E.splice(0, n.preferredBatchSize);
				L(), await It(C, ir, ur, !1);
			}
			const D = this.now(), I = await ws(oe, a);
			A = j(this.now(), D), h += A, qe(a);
			const z = S.finish(oe.sampleCount, I);
			or = z.allPlans, Pe = or.length, Wr = Pe, Qe = oe.sampleCount / oe.sampleRate, qn = Math.floor(oe.sampleCount / $) * $, wa = Pe, r = Wn(), lr = [...E, ...z.remainingPlans], ee !== void 0 && (ee.sealPrimaryWindows(Pe), de(!0));
		} catch (m) {
			throw await Vn(), m;
		}
		const Ra = Pe % n.preferredBatchSize;
		if (!(Ra > 0 && Pe > 2 * n.preferredBatchSize)) await It(lr, ir, ur);
		else {
			const m = lr.length - Ra;
			await It(lr.slice(0, m), ir, ur);
			const S = this.now(), E = Gr.snapshot();
			H += j(this.now(), S);
			let L = [];
			if (E.tokens.length > 1) {
				const C = this.now();
				ya = await ys(oe, qr, a);
				const M = j(this.now(), C);
				h += M, P += M;
				const W = Math.min(32, n.preferredBatchSize - Ra), se = this.now(), Ne = F, Ue = /* @__PURE__ */ new Set(), $e = [];
				for (let We = 0; We + 1 < E.tokens.length && $e.length < W; We += 1) {
					const he = $a(E.tokens, We);
					he === void 0 || Ue.has(he.startFrame) || await Pa(he, ya) < .5 || (Ue.add(he.startFrame), $e.push({
						id: -($e.length + 1),
						gap: he
					}));
				}
				v += Math.max(0, j(this.now(), se) - (F - Ne)), L = zr($e, "gap-start");
			}
			const D = lr.slice(m), I = Je(L);
			if (ee !== void 0 && L.length > 0) {
				const C = new Set(I.map(Me)), M = Je(zn(L.map(({ probe: W }) => W), "centered")).filter((W) => !C.has(Me(W))).length;
				ee.setEstimatedRepairWaves([I.length, M]), de();
			}
			for (const C of I) {
				const M = Me(C);
				sr.add(M), Sa.set(M, "final-primary");
			}
			const z = await It([...D, ...I], (C) => {
				C.window.index < Pe && ir(C);
			}, ur);
			for (const { window: C, decoded: M } of z) C.index < Pe || (B += 1, Dr.set(Me(C), M.tokens));
		}
		qe(a), i && this.postMessage({
			type: "paced-transcript-flush",
			jobId: e
		}), g = Qe, de(!0);
		const xu = this.now(), Ou = Gr.snapshot();
		G = j(this.now(), xu);
		let Xn = G, et = [...Ou.tokens], Zn = 0;
		if (w > 1 && et.length > 1) {
			const m = this.now();
			de(!0);
			let S = ya;
			if (S === void 0) {
				const I = this.now();
				S = await ys(oe, qr, a);
				const z = j(this.now(), I);
				h += z, P += z;
			}
			const E = /* @__PURE__ */ new Set();
			let L = 0;
			const D = async (I, z, C, M) => {
				const W = n.preferredBatchSize - C, se = 32 - y;
				if (M + 1 >= 3 || C === 0 || W <= 0 || se <= 0) return [];
				const Ne = this.now(), Ue = F, $e = z.flatMap(({ id: fe }) => {
					const Se = I.get(fe) ?? [];
					return Se.length > 0 ? [...Se] : [];
				});
				if ($e.length === 0) return v += j(this.now(), Ne), [];
				const We = new Set($e), he = [...et, ...$e];
				he.sort((fe, Se) => fe.startSample - Se.startSample);
				const kt = new Set(E), Y = Math.min(W, se), ne = [];
				for (let fe = 0; fe + 1 < he.length && ne.length < Y; fe += 1) {
					if (!We.has(he[fe]) && !We.has(he[fe + 1])) continue;
					const Se = $a(he, fe);
					Se === void 0 || kt.has(Se.startFrame) || await Pa(Se, S) < .5 || (kt.add(Se.startFrame), ne.push({
						id: -(ne.length + 1),
						gap: Se
					}));
				}
				return v += Math.max(0, j(this.now(), Ne) - (F - Ue)), zr(ne, "gap-start");
			};
			for (let I = 0; I < 3 && y < 32; I += 1) {
				const z = this.now(), C = F, M = [];
				for (let Y = 0; Y + 1 < et.length && y < 32; Y += 1) {
					const ne = $a(et, Y);
					ne === void 0 || E.has(ne.startFrame) || await Pa(ne, S) < .5 || (E.add(ne.startFrame), y += 1, M.push({
						id: L++,
						gap: ne
					}));
				}
				if (v += Math.max(0, j(this.now(), z) - (F - C)), M.length === 0) {
					ee?.setEstimatedRepairWaves([]), de(!0);
					break;
				}
				k += 1;
				const W = zr(M, "gap-start"), se = I + 1 < 3 && y < 32;
				if (ee !== void 0) {
					const Y = Je(W), ne = new Set(Y.map(Me)), fe = Je(zn(M, "centered")).filter((Se) => !ne.has(Me(Se))).length;
					ee.setEstimatedRepairWaves([Y.length, fe]), de();
				}
				await Kn(W);
				const Ne = Yn(W), Ue = M.filter(({ id: Y }) => (Ne.get(Y)?.length ?? 0) === 0);
				let $e = /* @__PURE__ */ new Map();
				if (Ue.length > 0) {
					const Y = zr(Ue, "centered"), ne = Je(Y).length;
					ee?.setEstimatedRepairWaves([ne]), de();
					const fe = await D(Ne, M, ne, I), Se = new Set(Je(Y).map((me) => Me(me)));
					for (const me of Je(fe)) {
						const Pt = Me(me);
						Se.has(Pt) || (sr.add(Pt), Sa.set(Pt, "cross-round"));
					}
					const K = [...Y, ...fe];
					ee?.setEstimatedRepairWaves([Je(K).length]), de(), await Kn(K), $e = Yn(Y);
				} else ee?.setEstimatedRepairWaves([]), de();
				const We = this.now(), he = [];
				for (const Y of M) {
					const ne = Ne.get(Y.id) ?? [], fe = ne.length > 0 ? ne : $e.get(Y.id) ?? [];
					he.push(...fe);
				}
				if (V += j(this.now(), We), he.length === 0) {
					ee?.setEstimatedRepairWaves([]), de(!0);
					break;
				}
				O += he.length;
				const kt = this.now();
				if (et = [...et, ...he], et.sort((Y, ne) => Y.startSample - ne.startSample), V += j(this.now(), kt), s) {
					const Y = this.now();
					Gn(et, Qe, Y);
				}
				ee?.setEstimatedRepairWaves(se ? [1, 1] : []), de(!0);
			}
			Zn = j(this.now(), m);
		} else ee?.setEstimatedRepairWaves([]);
		ee?.setEstimatedRepairWaves([]), de(!0);
		const Fu = this.now(), Nu = Ss(et, oe.sampleRate, n);
		_e = j(this.now(), Fu), Xn += pe + _e, qe(a);
		const Qn = d();
		u !== void 0 && (r = Wn()), U.sort((m, S) => m.submissionIndex - S.submissionIndex);
		const Uu = {
			trailingSpeechScanMs: A,
			adaptiveThresholdScanMs: P,
			gapEnergyScanMs: F,
			incrementalStitchMs: pe,
			prefixStitchMs: H,
			finalStitchMs: G,
			repairPlanningMs: v,
			repairSplicingMs: V,
			partialResultMs: ce,
			tokenDecodeMs: _e
		}, Jn = {
			...Va({
				audioDecoding: r,
				audioDurationSeconds: Qe,
				processedAudioSeconds: Qe,
				elapsedMs: Qn,
				audioReadMs: h,
				inferenceMs: f,
				frontendMs: p,
				encoderMs: _,
				decoderMs: b,
				completedWindows: w,
				totalWindows: Pe,
				repairGapProbes: y,
				repairWindowDecodes: B,
				repairRounds: k,
				recoveredTokens: O
			}),
			stitchingMs: Xn,
			repairMs: Zn,
			repairPrefetchWindowDecodes: sr.size,
			repairPrefetchCacheHits: Ea.size,
			repairPrefetchUnusedDecodes: sr.size - Ea.size,
			batchSubmissionTimeline: U,
			batchSubmissionTimelineOmitted: we,
			phaseTimings: Uu,
			totalMs: Qn
		};
		o && Te({
			phase: "done",
			fraction: ee.finish(),
			metrics: Jn
		}), this.postMessage({
			type: "result",
			jobId: e,
			result: {
				...Nu,
				metrics: Jn
			}
		});
	}
	cancel(e) {
		this.active?.jobId === e && this.active.controller.abort();
	}
	postRuntimeError(e, t = {}) {
		this.postMessage({
			type: "error",
			...t.requestId === void 0 ? {} : { requestId: t.requestId },
			...t.jobId === void 0 ? {} : { jobId: t.jobId },
			error: fp(e)
		});
	}
};
function wp(e, t) {
	const r = new bp({
		postMessage: (a) => e.postMessage(a),
		engineFactory: t
	});
	return e.addEventListener("message", (a) => {
		r.handleMessage(a.data);
	}), r;
}
var Ee = class extends Error {
	code;
	constructor(e, t) {
		super(t), this.name = "ParakeetRuntimeError", this.code = e;
	}
};
function Va(e) {
	const t = e.elapsedMs <= 0 ? 0 : e.processedAudioSeconds / (e.elapsedMs / 1e3);
	return {
		...e,
		speedFactor: t
	};
}
function yp() {
	return performance.now();
}
function j(e, t) {
	return Math.max(0, e - t);
}
function Ut(e) {
	return e !== void 0 && Number.isFinite(e) && e >= 0 ? e : 0;
}
function Ps(e) {
	if (!Number.isSafeInteger(e) || e <= 0) throw new Ee("INVALID_ENGINE_BATCH_SIZE", "Parakeet engine preferredBatchSize must be a positive safe integer");
}
function qe(e) {
	e.throwIfAborted();
}
function $s(e) {
	return e instanceof Error && e.name === "AbortError";
}
function Ka() {
	return performance.timeOrigin + performance.now();
}
function Rs(e, t, r, a) {
	return r === void 0 || a === void 0 ? 0 : Math.max(0, Math.min(t, a) - Math.max(e, r));
}
wp(globalThis, Ff);
