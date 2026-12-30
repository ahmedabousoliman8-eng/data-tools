// Runs a natural voice away from the page, so that the page stays quick. Engine: ONNX Runtime Web (MIT).
import * as ort from './voice/ort.js';
let ready = null; const voices = {};
onmessage = async ({ data: q }) => { try {
    if (q.wasm && !ready) { ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = q.wasm; ready = true; }
    if (q.drop) { await voices[q.lang]?.release?.(); delete voices[q.lang]; return postMessage({ id: q.id }); }
    if (q.model) { voices[q.lang] = await ort.InferenceSession.create(q.model, q.light ? { graphOptimizationLevel: 'basic', enableCpuMemArena: false, enableMemPattern: false } : {}); return postMessage({ id: q.id }); }
    const s = voices[q.lang], t = (d, type, dims) => new ort.Tensor(type, d, dims), o = await s.run({ input: t(BigInt64Array.from(q.ids, BigInt), 'int64', [1, q.ids.length]), input_lengths: t(BigInt64Array.from([BigInt(q.ids.length)]), 'int64', [1]), scales: t(Float32Array.from(q.scales), 'float32', [3]) }), pcm = Float32Array.from(o[s.outputNames[0]].data);
    let peak = 0, sum = 0; for (const v of pcm) { peak = Math.max(peak, Math.abs(v)); sum += v * v; } const up = Math.min(.95 / (peak || 1), .1 / (Math.sqrt(sum / pcm.length) || 1)); for (let i = 0; i < pcm.length; i++) pcm[i] *= up; postMessage({ id: q.id, pcm }, [pcm.buffer]);
} catch (e) { postMessage({ id: q.id, error: String(e) }); } };
