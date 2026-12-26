// Copies the homepage and dashboard build out of ../preview. The originals are not changed.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
fs.mkdirSync(at('../public'), { recursive: true });
fs.cpSync(at('../../preview/dashboard'), at('../public/dashboard'), { recursive: true });
fs.copyFileSync(at('../../preview/home/index.html'), at('../public/index.html'));
console.log('public/ is ready');
