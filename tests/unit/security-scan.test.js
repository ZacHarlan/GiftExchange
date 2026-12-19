/**
 * @jest-environment node
 */

const fs = require('fs');
const path = require('path');
const { reduce, reduceGitleaks } = require('../../scripts/security-scan/reduce-findings.js');
const { markdown } = require('../../scripts/security-scan/summarize.js');
const { conclusionFor } = require('../../scripts/security-scan/publish-checks.js');

const ROOT = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(`${ROOT}/${rel}`, 'utf8');

describe('security scan proposal', () => {
    test('workflow stays a proposal until a human copies it into .github/workflows', () => {
        expect(fs.existsSync(path.join(ROOT, 'docs/proposals/security-scan.yml'))).toBe(true);
        expect(fs.existsSync(path.join(ROOT, 'docs/proposals/security-scan.md'))).toBe(true);
        expect(fs.existsSync(path.join(ROOT, '.github/workflows/ci.yml'))).toBe(true);
        const activation = read('docs/proposals/security-scan.md');
        expect(activation).toMatch(/SECURITY-REVIEW:/);
        expect(activation).toMatch(/\.github\/workflows\/security-scan\.yml/);
    });

    test('existing CI workflow is unchanged', () => {
        const ci = read('.github/workflows/ci.yml');
        expect(ci).toMatch(/name: CI/);
        expect(ci).toMatch(/branches: \[main\]/);
        expect(ci).toMatch(/contents: read/);
        expect(ci).toMatch(/npm test/);
        expect(ci).toMatch(/npm run test:e2e/);
        expect(ci).not.toMatch(/gitleaks|osv-scanner|semgrep/i);
    });

    test('proposal workflow uses free scanners, required triggers, and least privilege', () => {
        const yml = read('docs/proposals/security-scan.yml');
        expect(yml).toMatch(/pull_request:/);
        expect(yml).toMatch(/branches: \[main\]/);
        expect(yml).toMatch(/workflow_dispatch:/);
        const publisher = read('scripts/security-scan/publish-checks.js');
        expect(yml + publisher).toMatch(/Gitleaks Findings/);
        expect(yml + publisher).toMatch(/OSV-Scanner Findings/);
        expect(yml + publisher).toMatch(/Semgrep Findings/);
        expect(yml).toMatch(/checks: write/);
        expect(yml).toMatch(/contents: read/);
        expect(yml).not.toMatch(/SEMGREP_APP_TOKEN\s*:/);
        expect(yml).not.toMatch(/gitleaks\/gitleaks-action/);
        expect(yml).not.toMatch(/github\/codeql-action/);
        expect(yml).not.toMatch(/leeenterprises/);
        expect(yml).toMatch(/--redact|run-gitleaks\.sh/);
        expect(yml).toMatch(/package-lock\.json|run-osv-scanner\.sh/);
    });

    test('scanner pins include SHA-256 digests', () => {
        const pins = read('scripts/security-scan/pins.env');
        expect(pins).toMatch(/GITLEAKS_VERSION=8\.30\.1/);
        expect(pins).toMatch(/GITLEAKS_LINUX_X64_SHA256=[0-9a-f]{64}/);
        expect(pins).toMatch(/OSV_SCANNER_VERSION=2\.8\.0/);
        expect(pins).toMatch(/OSV_SCANNER_LINUX_AMD64_SHA256=[0-9a-f]{64}/);
        expect(pins).toMatch(/SEMGREP_VERSION=1\.190\.0/);
    });

    test('osv-scanner.toml documents dated, reasoned ignores', () => {
        const toml = read('osv-scanner.toml');
        expect(toml).toMatch(/effectiveUntil/);
        expect(toml).toMatch(/reason/);
        expect(toml).toMatch(/IgnoredVulns/);
    });

    test('gitleaks reducer keeps rule, file, line and commit and drops secret values', () => {
        const reduced = reduceGitleaks([
            {
                RuleID: 'generic-api-key',
                File: 'config.js',
                StartLine: 12,
                Commit: 'abc123',
                Secret: 'super-secret-value',
                Match: 'api_key=super-secret-value',
            },
        ]);
        expect(reduced).toEqual([
            { rule: 'generic-api-key', file: 'config.js', line: 12, commit: 'abc123' },
        ]);
        expect(JSON.stringify(reduced)).not.toMatch(/super-secret-value/);
        expect(JSON.stringify(reduced)).not.toMatch(/Secret|Match/);
    });

    test('osv and semgrep reducers keep a compact public table', () => {
        const osv = reduce('osv', {
            results: [{
                source: { path: 'package-lock.json' },
                packages: [{
                    package: { name: 'example', version: '1.0.0' },
                    groups: [{ ids: ['GHSA-aaaa-bbbb-cccc'], max_severity: '7.5' }],
                    vulnerabilities: [{ id: 'GHSA-aaaa-bbbb-cccc', database_specific: { severity: 'HIGH' } }],
                }],
            }],
        });
        expect(osv).toEqual([{
            id: 'GHSA-aaaa-bbbb-cccc',
            package: 'example',
            version: '1.0.0',
            severity: 'HIGH',
            source: 'package-lock.json',
        }]);

        const semgrep = reduce('semgrep', {
            results: [{
                check_id: 'javascript.lang.security.audit.example',
                path: 'script.js',
                start: { line: 9 },
                extra: { severity: 'WARNING', lines: 'const password = "nope"', message: 'do not publish this snippet' },
            }],
        });
        expect(semgrep).toEqual([{
            rule: 'javascript.lang.security.audit.example',
            file: 'script.js',
            line: 9,
            severity: 'WARNING',
        }]);
        expect(JSON.stringify(semgrep)).not.toMatch(/password/);
    });

    test('summaries are markdown tables and check conclusions fail on findings', () => {
        const text = markdown('gitleaks', {
            count: 1,
            findings: [{ rule: 'generic-api-key', file: 'a.js', line: 3, commit: 'def' }],
        });
        expect(text).toMatch(/\| Rule \| File \| Line \| Commit \|/);
        expect(text).toMatch(/generic-api-key/);
        expect(conclusionFor({ count: 0 }, 'success')).toBe('success');
        expect(conclusionFor({ count: 2 }, 'success')).toBe('failure');
        expect(conclusionFor(null, 'success')).toBe('failure');
        expect(conclusionFor({ count: 0 }, 'failure')).toBe('failure');
    });
});
