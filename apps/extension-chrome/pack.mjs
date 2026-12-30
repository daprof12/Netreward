// Makes chrome-dist, edge-dist and the two store files from dist. The store versions leave out localhost, which only testers need.
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { deflateRawSync, crc32 } from 'node:zlib';
import { join } from 'node:path';
import { requirePass } from '../../tests/money/gate.mjs';

requirePass(); // no store files without the money tests
const here = import.meta.dirname;
for (const [store, source] of [['chrome', 'manifest.json'], ['edge', 'manifest-edge.json']]) {
  const out = join(here, `${store}-dist`);
  rmSync(out, { recursive: true, force: true });
  cpSync(join(here, 'dist'), out, { recursive: true });
  rmSync(join(out, 'manifest-edge.json'), { force: true });
  const manifest = JSON.parse(readFileSync(join(here, 'public', source), 'utf8'));
  for (const c of manifest.content_scripts) c.matches = c.matches.filter((m) => !m.includes('localhost'));
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));

  // A plain zip file. The manifest must be at the top, not inside a folder.
  const parts = [], index = [];
  let at = 0;
  const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  for (const f of files) {
    const path = join(f.parentPath, f.name);
    const name = Buffer.from(path.slice(out.length + 1).replaceAll('\\', '/'));
    const data = readFileSync(path), packed = deflateRawSync(data, { level: 9 });
    const head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0); head.writeUInt16LE(0x0800, 2); head.writeUInt16LE(8, 4); head.writeUInt16LE(0, 6); head.writeUInt16LE(0x21, 8);
    head.writeUInt32LE(crc32(data), 10); head.writeUInt32LE(packed.length, 14); head.writeUInt32LE(data.length, 18); head.writeUInt16LE(name.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), head, name, packed);
    const more = Buffer.alloc(14);
    more.writeUInt32LE(at, 10);
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), head, more, name);
    at += 30 + name.length + packed.length;
  }
  const list = Buffer.concat(index), end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16);
  writeFileSync(join(here, `netreward-${store}.zip`), Buffer.concat([...parts, list, end]));
  console.log(`netreward-${store}.zip: version ${manifest.version}, ${files.length} files`);
}
