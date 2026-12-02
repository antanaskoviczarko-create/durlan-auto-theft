// Artifact build only: turns every .glb in the output folder into <name>.glb.json ({ glb: base64 }) and removes the
// .glb, since the Claude artifact host does not serve .glb files. See src/packedglb.js.
//   node scripts/pack_glb.mjs dist-artifact
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2] || 'dist-artifact';
let n = 0;
for (const sub of ['cars', 'people']) for (const f of fs.readdirSync(path.join(dir, sub))) {
  if (!f.endsWith('.glb')) continue;
  const p = path.join(dir, sub, f);
  fs.writeFileSync(p + '.json', JSON.stringify({ glb: fs.readFileSync(p).toString('base64') }));
  fs.unlinkSync(p); n++;
}
console.log(`packed ${n} models in ${dir}`);
