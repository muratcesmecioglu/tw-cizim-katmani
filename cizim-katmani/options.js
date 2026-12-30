const $ = i => document.getElementById(i), S = chrome.storage.local, say = m => { $('msg').textContent = m; };
const drawings = async () => Object.fromEntries(Object.entries(await S.get(null)).filter(([k, v]) => k.startsWith('d:') && v && Array.isArray(v.items)));
async function show() {
  const a = Object.entries(await drawings()).sort((x, y) => x[0].localeCompare(y[0]));
  $('t').replaceChildren(...a.map(([k, v]) => {
    const tr = document.createElement('tr'), b = document.createElement('button'); b.textContent = 'Sil';
    b.onclick = () => confirm(`${k.slice(2)} üzerindeki ${v.items.length} çizim kalıcı olarak silinsin mi?`) && S.remove(k);
    [k.slice(2), v.items.length, b].forEach(c => { const td = document.createElement('td'); td.append(c); tr.append(td); }); return tr;
  }));
  if (!a.length) { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 3; td.textContent = 'Henüz kayıtlı çizim yok.'; tr.append(td); $('t').append(tr); }
}
$('exp').onclick = async () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'cizim-katmani', v: 1, data: await drawings() }, null, 1)], { type: 'application/json' }));
  a.download = `cizim-yedek-${new Date().toISOString().slice(0, 10)}.json`; a.click(); say('Yedek indirildi.');
};
$('impb').onclick = () => $('imp').click();
$('imp').onchange = async e => {
  try {
    const j = JSON.parse(await e.target.files[0].text()); if (j.app !== 'cizim-katmani' || !j.data) throw 0;
    const cur = await drawings(), out = {}; let n = 0;
    const good = d => d && typeof d.id === 'string' && typeof d.type === 'string' && /^#[0-9a-f]{6}$/i.test(d.color) && d.w > 0 && d.w < 9 && Array.isArray(d.pts) && d.pts.length && d.pts.every(p => p && Number.isFinite(p.t) && Number.isFinite(p.p));
    for (const k in j.data) if (k.startsWith('d:') && Array.isArray(j.data[k].items)) {
      const m = new Map(((cur[k] || {}).items || []).map(d => [d.id, d])); for (const d of j.data[k].items) if (good(d)) { m.set(d.id, d); n++; }
      if (m.size) out[k] = { v: 1, src: 'import', items: [...m.values()] };
    }
    await S.set(out); say(`${n} çizim yüklendi. Mevcut çizimler korundu.`);
  } catch (x) { say('Bu dosya geçerli bir yedek değil.'); }
  e.target.value = '';
};
chrome.storage.onChanged.addListener(show); show();
