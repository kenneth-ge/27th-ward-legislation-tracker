// Frontend logic for the Chicago Legislation Tracker.
const $ = sel => document.querySelector(sel);
const api = async (path, opts) => {
  const res = await fetch(path, opts);
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  return res.json();
};

const LEVELS = { federal: 'Federal', state: 'State', county: 'County' };

function toast(msg, kind = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast ${kind}`;
  setTimeout(() => (t.className = 'toast hidden'), 3200);
}

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
const esc = s => (s ?? '').toString().replace(/[&<>"]/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- Rendering ------------------------------------------------------------
function cardHTML(it, column) {
  const lvl = it.source;
  const moveBtn = column === 'new'
    ? `<button class="move" data-id="${it.id}" data-to="filtered">Move to Chicago-Related →</button>`
    : `<button class="move" data-id="${it.id}" data-to="new">← Move back</button>`;
  let reason = '';
  if (it.ai_reason && column === 'filtered')
    reason = `<div class="reason">✓ ${esc(it.ai_reason)}</div>`;
  else if (it.ai_reason && it.ai_related === 0)
    reason = `<div class="reason no">✕ ${esc(it.ai_reason)}</div>`;

  return `
  <div class="card lvl-${lvl}">
    <div class="row1">
      <span class="badge ${lvl}">${LEVELS[lvl] || lvl}</span>
      <span class="ident">${esc(it.identifier)}</span>
    </div>
    <h3>${esc(it.title)}</h3>
    <p class="summary">${esc((it.summary || '').slice(0, 260))}</p>
    <div class="meta">
      <span>Introduced ${fmtDate(it.introduced_on)}</span>
      ${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener">View source ↗</a>` : ''}
    </div>
    ${reason}
    ${moveBtn}
  </div>`;
}

async function refreshLists() {
  const data = await api('/api/legislation');
  $('#count-new').textContent = data.new.length;
  $('#count-filtered').textContent = data.filtered.length;
  $('#list-new').innerHTML = data.new.length
    ? data.new.map(it => cardHTML(it, 'new')).join('')
    : '<p class="empty" style="color:#687587;font-size:.82rem">No legislation yet. Click “Download new legislation”.</p>';
  $('#list-filtered').innerHTML = data.filtered.length
    ? data.filtered.map(it => cardHTML(it, 'filtered')).join('')
    : '<p class="empty" style="color:#687587;font-size:.82rem">Run the Filter to populate, or move items here manually.</p>';

  document.querySelectorAll('.move').forEach(btn => {
    btn.onclick = async () => {
      await api('/api/move', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: Number(btn.dataset.id), column: btn.dataset.to }),
      });
      refreshLists();
    };
  });
}

async function refreshStatus() {
  const s = await api('/api/status');
  const parts = s.sources.map(src =>
    `${src.label}: ${src.lastSynced ? 'synced ' + fmtDate(src.lastSynced) : 'never'}`);
  $('#status').innerHTML =
    `${parts.join(' &nbsp;·&nbsp; ')}<br>AI: ${s.aiEnabled ? '<b>live (Claude)</b>' : 'sample mode (no API key)'}`;
}

async function refreshReport() {
  const r = await api('/api/report');
  $('#report').innerHTML = r.content
    ? renderMarkdown(r.content)
    : '<p class="empty">No report yet. Filter some legislation, then click “Summarize”.</p>';
  $('#report-time').textContent = r.generated_at ? fmtDate(r.generated_at) : '';
}

// ---- Minimal Markdown renderer (headings, bold, italic, lists, links) -----
function renderMarkdown(md) {
  const lines = esc(md).split('\n');
  let html = '', inList = false;
  const inline = t => t
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*(?!\s)([^*]+?)\*/g, '$1<em>$2</em>')
    .replace(/_(.+?)_/g, '<em>$1</em>')
    .replace(/\[(.+?)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  for (let raw of lines) {
    const line = raw.trim();
    if (/^#{1,6}\s/.test(line)) {
      if (inList) { html += '</ul>'; inList = false; }
      const level = line.match(/^#+/)[0].length;
      html += `<h${level}>${inline(line.replace(/^#+\s/, ''))}</h${level}>`;
    } else if (/^[-*]\s/.test(line)) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${inline(line.replace(/^[-*]\s/, ''))}</li>`;
    } else if (line === '') {
      if (inList) { html += '</ul>'; inList = false; }
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<p>${inline(line)}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html;
}

// ---- Actions --------------------------------------------------------------
function busy(btn, label, fn) {
  return async () => {
    const orig = btn.textContent;
    btn.disabled = true; btn.textContent = label;
    try { await fn(); }
    catch (e) { toast(e.message, 'err'); }
    finally { btn.disabled = false; btn.textContent = orig; }
  };
}

$('#downloadBtn').onclick = busy($('#downloadBtn'), '⬇ Downloading…', async () => {
  const r = await api('/api/download', { method: 'POST' });
  const ins = r.report.reduce((a, x) => a + (x.inserted || 0), 0);
  const mock = r.report.some(x => x.usingMock);
  await Promise.all([refreshLists(), refreshStatus()]);
  toast(`Downloaded ${ins} new item(s)${mock ? ' (sample data)' : ''}.`, 'ok');
});

$('#filterBtn').onclick = busy($('#filterBtn'), 'Filtering…', async () => {
  const r = await api('/api/filter', { method: 'POST' });
  await refreshLists();
  toast(`Judged ${r.judged}, moved ${r.moved} to Chicago-Related.`, 'ok');
});

$('#summarizeBtn').onclick = busy($('#summarizeBtn'), 'Writing…', async () => {
  const r = await api('/api/summarize', { method: 'POST' });
  if (r.unchanged) {
    toast('Nothing in “Chicago-Related” to report on yet.', 'err');
    return;
  }
  // The board clears after a report: items just covered are archived off it,
  // so the next download shows only legislation new since this report.
  await Promise.all([refreshReport(), refreshLists()]);
  toast(`Report generated from ${r.count} item(s); board cleared (${r.archived} archived).`, 'ok');
});

// ---- Edit modals ----------------------------------------------------------
let modalState = null; // { getUrl, putUrl }
function openModal({ title, help, getUrl, putUrl }) {
  modalState = { putUrl };
  $('#modal-title').textContent = title;
  $('#modal-help').textContent = help;
  api(getUrl).then(d => {
    $('#modal-text').value = d.value;
    modalState.default = d.default;
  });
  $('#modal').classList.remove('hidden');
}
$('#editRubricBtn').onclick = () => openModal({
  title: 'Edit filtering rubric',
  help: 'This is the instruction the AI uses to decide whether legislation is related to the City of Chicago.',
  getUrl: '/api/rubric', putUrl: '/api/rubric',
});
$('#editPromptBtn').onclick = () => openModal({
  title: 'Edit report prompt',
  help: 'This is the instruction the AI uses to write the briefing report from the Chicago-related legislation.',
  getUrl: '/api/summary-prompt', putUrl: '/api/summary-prompt',
});
$('#modal-cancel').onclick = () => $('#modal').classList.add('hidden');
$('#modal-reset').onclick = () => { if (modalState?.default != null) $('#modal-text').value = modalState.default; };
$('#modal-save').onclick = async () => {
  await api(modalState.putUrl, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value: $('#modal-text').value }),
  });
  $('#modal').classList.add('hidden');
  toast('Saved.', 'ok');
};
$('#modal').onclick = e => { if (e.target.id === 'modal') $('#modal').classList.add('hidden'); };

// ---- Init -----------------------------------------------------------------
(async function init() {
  await Promise.all([refreshStatus(), refreshLists(), refreshReport()]);
})();
