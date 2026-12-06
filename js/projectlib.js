/* Project helpers that do not touch the page, so they can be unit-tested in node.
   A "directory handle" is anything shaped like the browser's FileSystemDirectoryHandle:
   entries() async iterator of [name, handle], handle.kind 'file'|'directory', getDirectoryHandle(name,{create}). */
(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  else { root.RBS = root.RBS || {}; root.RBS.projectlib = api; }
})(typeof self !== 'undefined' ? self : this, function(){
  const safe = s => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').replace(/\s+/g, ' ').trim();
  const baseOf = n => String(n).replace(/\.[^.]+$/, '');
  const VIDEO = /\.(mp4|mov|m4v|mxf|mts|m2ts|avi|webm)$/i;

  // Find each wanted clip (by name without extension) anywhere under dir. Returns {found:{name:relativePath}, missing:[names], scanned}
  async function scan(dir, wanted, maxDepth){
    const want = new Map(); wanted.forEach(n => want.set(String(n).toLowerCase(), n));
    const found = {}; let scanned = 0;
    async function walk(d, prefix, depth){
      for await (const [name, h] of d.entries()){
        if(name.startsWith('.')) continue;
        if(h.kind === 'directory'){ if(depth > 0) await walk(h, prefix + name + '/', depth - 1); continue; }
        if(!VIDEO.test(name)) continue;
        scanned++;
        const key = baseOf(name).toLowerCase();
        if(want.has(key) && !(want.get(key) in found)) found[want.get(key)] = prefix + name;
      }
    }
    await walk(dir, '', maxDepth == null ? 6 : maxDepth);
    return {found, missing: [...want.values()].filter(n => !(n in found)), scanned};
  }

  // Folders created for a project, in order.
  const layout = name => ({root: safe(name) || 'Reel Bin Project', subs: ['Clips', 'Marks']});

  async function createLayout(parentDir, name){
    const L = layout(name);
    const root = await parentDir.getDirectoryHandle(L.root, {create: true});
    const subs = {};
    for(const s of L.subs) subs[s] = await root.getDirectoryHandle(s, {create: true});
    return {root, subs, rootName: L.root};
  }

  return {safe, baseOf, scan, layout, createLayout, VIDEO};
});
