/* RefCheck on-device AI. A small open model (Qwen2.5-0.5B-Instruct) runs inside the browser through
   Transformers.js: nothing is sent to any AI service. It only HELPS: it re-reads messy references and
   explains differences. Whether a reference exists is still decided by the databases, never by the model. */
(() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
  const MODEL = 'onnx-community/Qwen2.5-0.5B-Instruct';
  const KEY = 'refcheck-ai';
  let pipe = null, loading = null, mode = '';

  const store = {
    get() { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } },
    set(v) { try { v ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch {} },
  };
  const hasGPU = () => typeof navigator !== 'undefined' && 'gpu' in navigator;
  const norm = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const words = t => norm(t).split(' ').filter(w => w.length > 2);

  async function load(onProgress) {
    if (pipe) return pipe;
    if (loading) return loading;
    loading = (async () => {
      const lib = await import(LIB);
      const files = {};
      const progress = e => {
        if (e.status === 'progress' && e.total) {
          files[e.file] = { loaded: e.loaded, total: e.total };
          const all = Object.values(files);
          const loaded = all.reduce((t, f) => t + f.loaded, 0), total = all.reduce((t, f) => t + f.total, 0);
          onProgress?.({ loaded, total, pct: total ? Math.min(99, Math.round(loaded / total * 100)) : 0 });
        }
      };
      const tries = hasGPU() ? [['webgpu', 'q4f16'], ['wasm', 'q8']] : [['wasm', 'q8']];
      let last;
      for (const [device, dtype] of tries) {
        try { pipe = await lib.pipeline('text-generation', MODEL, { device, dtype, progress_callback: progress }); mode = device; break; }
        catch (e) { last = e; }
      }
      if (!pipe) throw last || new Error('The model could not be loaded.');
      store.set(true);
      return pipe;
    })();
    try { return await loading; } finally { loading = null; }
  }

  async function ask(messages, maxTokens = 220) {
    const p = await load();
    const out = await p(messages, { max_new_tokens: maxTokens, do_sample: false, return_full_text: false });
    const g = out?.[0]?.generated_text;
    return String(Array.isArray(g) ? g[g.length - 1]?.content : g || '').trim();
  }

  const SHOT_IN = 'Reference: Kim, J., Lee, S. & Park, H. (2019). Handover prediction in LEO satellite networks using deep learning. IEEE Trans. Wireless Commun., 18(4), 2201-2214.';
  const SHOT_OUT = '{"authors":"Kim, J., Lee, S. & Park, H.","title":"Handover prediction in LEO satellite networks using deep learning","year":"2019","venue":"IEEE Trans. Wireless Commun."}';

  /* Read the fields of a reference. The answer is rejected unless the title really appears in the reference text. */
  async function parse(raw) {
    const text = await ask([
      { role: 'system', content: 'You split a bibliographic reference into fields. Reply with one line of JSON only: {"authors":"","title":"","year":"","venue":""}. Copy the words exactly as written in the reference. Never add, translate, correct or invent anything. Use an empty string when a field is missing.' },
      { role: 'user', content: SHOT_IN },
      { role: 'assistant', content: SHOT_OUT },
      { role: 'user', content: 'Reference: ' + String(raw).replace(/\s+/g, ' ').slice(0, 700) },
    ], 160);
    let obj = null;
    const a = text.indexOf('{'), b = text.lastIndexOf('}');
    if (a >= 0 && b > a) { try { obj = JSON.parse(text.slice(a, b + 1)); } catch {} }
    if (!obj) { const m = text.match(/"title"\s*:\s*"([^"]+)"/); if (m) obj = { title: m[1] }; }
    const title = String(obj?.title || '').replace(/\s+/g, ' ').trim();
    if (title.length < 8 || title.length > 250) return null;
    const have = new Set(words(raw)), want = words(title);
    if (!want.length || want.filter(w => have.has(w)).length / want.length < 0.8) return null;   // not really in the reference
    const year = /^(?:19|20)\d{2}$/.test(String(obj?.year || '')) && norm(raw).includes(String(obj.year)) ? String(obj.year) : '';
    return { title, year, authors: String(obj?.authors || ''), venue: String(obj?.venue || '') };
  }

  /* Plain-language explanation of the differences, written only from the facts it is given. */
  async function explain(facts) {
    return ask([
      { role: 'system', content: 'You help a researcher fix a citation. You are given facts comparing their reference with a database record. In two or three short sentences say what differs and what to change. Mention only differences that appear in the facts. If nothing differs, say the reference matches. Do not invent details.' },
      { role: 'user', content: facts },
    ], 150);
  }

  window.RefAI = {
    model: MODEL,
    supported: () => typeof WebAssembly !== 'undefined',
    ready: () => Boolean(pipe),
    enabledBefore: store.get,
    device: () => mode || (hasGPU() ? 'webgpu' : 'wasm'),
    sizeLabel: () => hasGPU() ? 'about 480 MB' : 'about 510 MB',
    load, parse, explain,
  };
})();
