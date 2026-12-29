// يكتب بصمة الملفات في sw.js، فيعرف الجهاز أن إصدارًا جديدًا وصل. شغّله قبل كل commit يغيّر public
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const dir = new URL('../public/', import.meta.url), h = createHash('sha256');
const sw = readFileSync(new URL('sw.js', dir), 'utf8').replace(/VERSION = '[^']*'/, "VERSION = 'dev'");
for (const f of readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== 'sw.js').map(f => (f.parentPath + '/' + f.name)).sort()) h.update(readFileSync(f));
const next = sw.replace("'dev'", `'${h.update(sw).digest('hex').slice(0, 10)}'`);
if (next !== readFileSync(new URL('sw.js', dir), 'utf8')) writeFileSync(new URL('sw.js', dir), next);
