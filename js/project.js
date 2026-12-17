/* Project: a name, a project folder with an empty Clips folder (created up front), and the footage folder
   (stays where it is; we read its name and find each clip inside, including subfolders).
   Folder handles are kept in IndexedDB so the next visit reuses them (the browser re-asks permission once). */
(function(){
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const lib = RBS.projectlib, KEY = 'rbs_project_v1';
  const hasPicker = () => !!window.showDirectoryPicker;
  let P = Object.assign({name: '', rootName: '', parentName: '', sourceName: '', sourcePath: '', rel: {}, found: 0, wanted: 0}, RBS.get(KEY, {}) || {});
  const save = () => RBS.set(KEY, P);

  // ---- handles in IndexedDB ----
  function idb(){ return new Promise((res, rej) => { const r = indexedDB.open('rbs_handles', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  const mem = {};
  async function putH(k, v){ mem[k] = v; try { const db = await idb(); await new Promise((res, rej) => { const t = db.transaction('h', 'readwrite'); t.objectStore('h').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch(e){} }
  async function getH(k){ if(mem[k]) return mem[k]; try { const db = await idb(); return await new Promise((res, rej) => { const q = db.transaction('h').objectStore('h').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }); } catch(e){ return null; } }
  async function allowed(h){
    if(!h) return false;
    try { if((await h.queryPermission({mode: 'readwrite'})) === 'granted') return true; return (await h.requestPermission({mode: 'readwrite'})) === 'granted'; } catch(e){ return false; }
  }

  const defaultName = () => {
    const t = RBS.marker && RBS.marker.team && RBS.marker.team();
    const d = t && t.gameDate ? new Date(t.gameDate) : new Date();
    const ds = isNaN(d) ? '' : d.toISOString().slice(0, 10);
    return [t && t.name, t && t.opponent ? 'vs ' + t.opponent : '', ds].filter(Boolean).join(' ') || 'Reel Bin Project';
  };
  const clipNames = () => (RBS.marker ? RBS.marker.clips() : []).map(c => c.name);
  const ready = () => !!(P.name && (P.rootName || P.skipFolder));

  // Handle for the Clips folder. Must be called from a click so the permission prompt can show.
  async function clipsHandle(){
    const h = await getH('clips');
    return (await allowed(h)) ? h : null;
  }
  // Creates Project/Clips and Project/Marks inside a folder the person picks.
  async function chooseProjectFolder(name){
    const parent = await window.showDirectoryPicker({mode: 'readwrite', id: 'reelbin-projects'});
    const made = await lib.createLayout(parent, name);
    await putH('clips', made.subs.Clips); await putH('marks', made.subs.Marks); await putH('root', made.root);
    P.skipFolder = false; P.name = name; P.rootName = made.rootName; P.parentName = parent.name; save();
    return made;
  }
  async function chooseSource(){
    const dir = await window.showDirectoryPicker({mode: 'read', id: 'reelbin-footage'});
    const names = clipNames();
    const r = await lib.scan(dir, names);
    P.sourceName = dir.name; P.rel = r.found; P.found = Object.keys(r.found).length; P.wanted = names.length; P.missing = r.missing; save();
    await putH('source', dir);
    return r;
  }

  // ---- dialog ----
  const box = document.createElement('div');
  box.id = 'projDlg'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Project');
  box.innerHTML = '<div class="hs-scrim" id="projScrim"></div><div class="hs-card cd-card"><div class="hs-h"><b>Project</b><button class="btn sm icon ghost" id="projX" aria-label="Close">✕</button></div><div class="hs-b" id="projBody"></div></div>';
  document.body.appendChild(box);
  let after = null;
  const close = () => { box.hidden = true; };
  $('projX').addEventListener('click', close); $('projScrim').addEventListener('click', close);
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && !box.hidden) close(); });

  function row(n, title, done, bodyHtml){
    return `<div class="pj-row ${done ? 'done' : ''}"><span class="pj-n">${done ? '✓' : n}</span><div class="pj-b"><b>${esc(title)}</b>${bodyHtml}</div></div>`;
  }
  function paint(msg){
    const nameVal = $('pjName') ? $('pjName').value : (P.name || defaultName());
    const folderDone = !!P.rootName, srcDone = !!P.sourceName;
    $('projBody').innerHTML =
      row(1, 'Name this project', !!P.name && folderDone, `<input class="inp" id="pjName" style="width:100%" value="${esc(nameVal)}" aria-label="Project name">`) +
      row(2, 'Create the project folder', folderDone,
        folderDone ? `<span class="pj-ok">${esc(P.parentName)} › ${esc(P.rootName)} › Clips (empty, ready)</span><button class="btn sm ghost" id="pjFolder">Change</button>`
        : (hasPicker() ? '<button class="btn lime" id="pjFolder">Choose where it goes</button><span class="pj-hint-line">Pick a folder you made for this, like Sports › Game 1. Chrome refuses a whole drive (like DeepBag), Desktop, Documents, Downloads or your home folder: “contains system files”. If you see that box, press Choose a different folder and go one level in.</span>' : '<span class="pj-warn">This browser cannot create folders. Use Chrome. Clips will go to Downloads.</span>')) +
      row(3, 'Pick the footage folder (stays where it is)', srcDone,
        srcDone ? `<span class="pj-ok">${esc(P.sourceName)} · found ${P.found} of ${P.wanted} clip${P.wanted === 1 ? '' : 's'}</span>${P.found < P.wanted ? `<span class="pj-warn">Not found: ${esc((P.missing || []).slice(0, 4).join(', '))}${(P.missing || []).length > 4 ? '…' : ''}. Load those clips from this folder or pick another.</span>` : ''}<button class="btn sm ghost" id="pjSource">Change</button>`
        : (hasPicker() ? '<button class="btn" id="pjSource">Choose the footage folder</button><span class="pj-hint-line">Pick a folder you made for this, like Sports › Game 1. Chrome refuses a whole drive (like DeepBag), Desktop, Documents, Downloads or your home folder: “contains system files”. If you see that box, press Choose a different folder and go one level in.</span>' : '')) +
      `<div class="pj-row ${P.sourcePath ? 'done' : ''}"><span class="pj-n">${P.sourcePath ? '✓' : 4}</span><div class="pj-b"><b>Full path of the footage folder (only Resolve needs it)</b><input class="inp" id="pjPath" style="width:100%" value="${esc(P.sourcePath)}" placeholder="/Volumes/DeepBag/Sports/Game 1"><span class="pj-hint-line">Finder: right-click the folder, hold Option, “Copy … as Pathname”.</span></div></div>` +
      (msg ? `<div class="notice err" style="margin:0 0 12px"><span class="nd"></span><div class="nb"><b>${esc(msg)}</b></div></div>` : '') +
      (folderDone ? '' : '<p class="pj-warn" style="margin:0 0 8px">Save project unlocks when step 2 shows a ✓. Press “Choose where it goes”, pick a folder, then press “Edit files” if Chrome asks.</p>') +
      `<button class="btn lime cd-go" id="pjDone" ${folderDone ? '' : 'disabled'}>Save project</button>` +
      (folderDone ? '' : '<button class="btn sm ghost" id="pjSkip" style="margin-top:8px">Skip for now: save clips to Downloads</button>');
    const nm = () => { const v = lib.safe($('pjName').value); return v || defaultName(); };
    $('pjName').addEventListener('change', () => { P.name = nm(); save(); });
    $('pjPath').addEventListener('change', () => { P.sourcePath = $('pjPath').value.trim().replace(/^['"]|['"]$/g, ''); save(); paint(); });
    const f = $('pjFolder');
    if(f) f.addEventListener('click', async () => {
      try { await chooseProjectFolder(nm()); paint(); }
      catch(e){ if(e && e.name === 'AbortError') paint('No folder was chosen. Press the button again and pick a folder inside your drive.'); else if(e) paint(/system files|not allowed|Security/i.test((e.name || '') + (e.message || '')) ? 'Chrome would not open that folder. Pick a folder inside the drive (for example Sports › Game 1), not the drive itself, Desktop, Documents or Downloads.' : 'Could not create the folder: ' + (e.message || e)); }
    });
    const s = $('pjSource');
    if(s) s.addEventListener('click', async () => {
      try { await chooseSource(); paint(); }
      catch(e){ if(e && e.name !== 'AbortError') paint(/system files|not allowed|Security/i.test((e.name || '') + (e.message || '')) ? 'Chrome would not open that folder. Pick the folder that holds your video files (for example Sports › Game 1), not the whole drive, Desktop, Documents or Downloads.' : 'Could not read that folder: ' + (e.message || e)); }
    });
    const sk = $('pjSkip');
    if(sk) sk.addEventListener('click', () => { P.name = nm(); P.skipFolder = true; save(); close(); RBS.emit('project-changed', P); const cb = after; after = null; if(cb) cb(); });
    $('pjDone').addEventListener('click', () => { P.name = nm(); save(); close(); RBS.emit('project-changed', P); const cb = after; after = null; if(cb) cb(); });
  }
  function open(cb){ after = cb || null; box.hidden = false; paint(); }
  // Run cb once a project exists; open the dialog first if not.
  function require(cb){ if(ready()) cb(); else open(cb); }

  RBS.project = {get: () => P, ready, open, require, clipsHandle, defaultName, hasPicker,
    relPath: name => (P.rel || {})[name] || null,
    update(patch){ Object.assign(P, patch); save(); RBS.emit('project-changed', P); }};
})();
