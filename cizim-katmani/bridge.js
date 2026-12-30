// Sayfa dünyasındaki main.js ile chrome.storage.local arasındaki köprü.
// Yalnızca "d:<sembol>" ve "settings" anahtarlarına izin verir.
(() => {
  const ok = k => typeof k === 'string' && (k === 'settings' || k.startsWith('d:'));
  const post = m => window.postMessage({ __cizim: 'res', ...m }, location.origin);
  window.addEventListener('message', async e => {
    const m = e.data;
    if (e.source !== window || !m || m.__cizim !== 'req' || !ok(m.key)) return;
    try {
      if (m.op === 'get') {
        const r = await chrome.storage.local.get(m.key);
        post({ id: m.id, val: r[m.key] ?? null });
      } else if (m.op === 'set') {
        if (m.val === null) await chrome.storage.local.remove(m.key);
        else await chrome.storage.local.set({ [m.key]: m.val });
        post({ id: m.id, val: true });
      }
    } catch (err) {
      post({ id: m.id, err: String(err && err.message || err) });
    }
  });
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    for (const k in ch) if (ok(k)) post({ change: k, val: ch[k].newValue ?? null });
  });
})();
