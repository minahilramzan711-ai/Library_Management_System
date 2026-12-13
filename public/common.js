const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function api(url, body, method) {
  const res = await fetch(url, body || method ? { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const data = await res.json();
  if (!res.ok) { alert(data.error); throw new Error(data.error); }
  return data;
}
function table(rows, extra) {
  if (!rows.length) return '<p>No records yet.</p>';
  const keys = Object.keys(rows[0]);
  return '<table><tr>' + keys.map(k => `<th>${esc(k)}</th>`).join('') + (extra ? '<th></th>' : '') + '</tr>' +
    rows.map(r => '<tr>' + keys.map(k => `<td>${esc(r[k])}</td>`).join('') + (extra ? `<td>${extra(r)}</td>` : '') + '</tr>').join('') + '</table>';
}
function onSubmit(sel, fn) {
  $(sel).onsubmit = async e => { e.preventDefault(); await fn(Object.fromEntries(new FormData(e.target)), e.target); };
}
async function logout() { await api('/api/logout', {}); location.reload(); }
