// Durlan fork: the Claude artifact host serves no .glb files, so the artifact build (npm run build:artifact)
// ships each model as <name>.glb.json = { "glb": "<base64 of the .glb>" } and this decodes it in memory.
// The normal build (npm run build) loads the .glb files as before.
export async function loadGLB(loader, url) {
  if (!import.meta.env.VITE_PACKED) return loader.loadAsync(url);
  const res = await fetch(url + '.json');
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const s = atob((await res.json()).glb), bin = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bin[i] = s.charCodeAt(i);
  return loader.parseAsync(bin.buffer, url.slice(0, url.lastIndexOf('/') + 1));
}
