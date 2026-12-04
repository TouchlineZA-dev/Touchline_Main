#!/usr/bin/env node
/**
 * Checks that a production build has none of the local-testing "test fan" code (Fan Zone without signing in).
 *
 * Builds in production mode into a temporary folder with Fan Zone switched on (so its code is in the bundle) and a
 * made-up test fan list, then searches every output file for the switcher, its env var names, its storage key and the
 * made-up token. Exits 1 if any is found. Run: npm run check:no-dev-fans
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = mkdtempSync(join(tmpdir(), 'touchline-prod-check-'));
const fakeToken = 'zzCheckDevFanTokenNotReal';

// Variables already in the environment win over .env files in Vite, so these apply even with a .env.local present.
const env = {
    ...process.env,
    VITE_SOCIAL_ENABLED: 'true',
    VITE_SOCIAL_DEV_FANS: JSON.stringify([{ name: 'Check Fan', token: fakeToken }]),
    VITE_SOCIAL_DEV_TOKEN: fakeToken
};

// CHECK_BUILD_MODE=development builds with import.meta.env.DEV on, to see the check catch the test-fan code.
const mode = process.env.CHECK_BUILD_MODE || 'production';
if (mode === 'development') env.NODE_ENV = 'development';
const vite = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
console.log(`Building in ${mode} mode into ${outDir} ...`);
const build = spawnSync(process.execPath, [vite, 'build', '--mode', mode, '--outDir', outDir, '--emptyOutDir'], { cwd: root, env, stdio: 'inherit' });
if (build.status !== 0) {
    rmSync(outDir, { recursive: true, force: true });
    console.error('The production build failed.');
    process.exit(build.status ?? 1);
}

const forbidden = [
    'VITE_SOCIAL_DEV_FANS',
    'VITE_SOCIAL_DEV_TOKEN',
    'socialDevFans',
    'DevFanSwitcher',
    'touchline.socialDevFan',
    'Test fan:',
    'Local test fans',
    fakeToken
];

const files = [];
const walk = (dir) => {
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else files.push(path);
    }
};
walk(outDir);

const hits = [];
let fanZoneBuilt = false;
for (const file of files) {
    if (!/\.(js|mjs|css|html|map|json|txt)$/.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    if (text.includes('touchline:social-token')) fanZoneBuilt = true;
    for (const needle of forbidden) if (text.includes(needle)) hits.push(`${needle}  in  ${file.slice(outDir.length + 1)}`);
}
rmSync(outDir, { recursive: true, force: true });

if (!fanZoneBuilt) {
    console.error('Fan Zone code was not found in the build, so the check proves nothing. Is VITE_SOCIAL_ENABLED read differently now?');
    process.exit(1);
}
if (hits.length > 0) {
    console.error('Local-testing code found in the production build:\n  ' + hits.join('\n  '));
    process.exit(1);
}
console.log(`OK: ${files.length} files checked; no test-fan code, env var names or tokens in the production build.`);
