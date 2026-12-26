// `next dev` (Next 16) writes an AGENTS.md at the repo root when it starts. When the e2e run created it (it was not
// there before, see playwright.config.ts) and it holds nothing but Next's own block, remove it again so a test run
// leaves no new file behind.
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export default async function globalTeardown() {
    if (process.env.E2E_AGENTS_MD_EXISTED !== '0') return;
    const file = join(__dirname, '..', '..', 'AGENTS.md');
    if (!existsSync(file)) return;
    const text = readFileSync(file, 'utf8').trim();
    const onlyNextBlock = text.startsWith('<!-- BEGIN:nextjs-agent-rules -->') && text.endsWith('<!-- END:nextjs-agent-rules -->')
        && text.split('<!-- BEGIN:').length === 2;
    if (onlyNextBlock) rmSync(file);
}
