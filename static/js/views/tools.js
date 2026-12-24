import { api, downloadBlobFile, resolveKmathsUrl, toast } from '../app.js';

export async function renderToolsView(container) {
  container.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div style="font-weight:650;font-size:16px;margin-bottom:8px;">Backup &amp; Export</div>
        <div class="muted" style="font-size:13px;margin-bottom:12px;">Download your complete kcompsci study progress (attempts, wrong queue, flashcard FSRS history, spec notes progress) as JSON or restore a previous backup.</div>
        <div class="flex gap-2 wrap">
          <button class="btn-primary btn-sm" id="exp-bk-btn">Export Backup JSON</button>
          <label class="btn btn-sm" style="cursor:pointer;">Import Backup JSON<input type="file" id="imp-bk-inp" accept=".json" style="display:none;" /></label>
        </div>
      </div>
      <div class="card">
        <div style="font-weight:650;font-size:16px;margin-bottom:8px;">Cross-App Switcher</div>
        <div class="muted" style="font-size:13px;margin-bottom:12px;">kcompsci and kmaths share your clean Light Studio experience while keeping separate databases and offline caches.</div>
        <a class="btn-primary btn-sm" href="${resolveKmathsUrl()}" style="text-decoration:none;display:inline-flex;">Open kmaths Study Studio ↗</a>
      </div>
    </div>
  `;
  container.querySelector('#exp-bk-btn')?.addEventListener('click', async () => {
    const data = await api('/api/backup/export');
    downloadBlobFile(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `kcompsci_backup_${new Date().toISOString().slice(0, 10)}.json`);
    toast('Backup downloaded.');
  });
  container.querySelector('#imp-bk-inp')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const json = JSON.parse(await f.text());
    await api('/api/backup/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) });
    toast('Backup restored!');
  });
}
