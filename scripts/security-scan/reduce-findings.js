#!/usr/bin/env node
// Reduce scanner reports to the fields that are safe to publish.
// Gitleaks raw reports can contain secret values; those fields are dropped.
'use strict';

const fs = require('fs');

function readJson(file) {
    if (!file || !fs.existsSync(file)) return null;
    const text = fs.readFileSync(file, 'utf8').trim();
    if (!text) return null;
    return JSON.parse(text);
}

function publicPath(file) {
    const text = String(file || '');
    const root = process.cwd();
    if (text === root) return '.';
    if (text.startsWith(root + '/')) return text.slice(root.length + 1);
    return text;
}

function reduceGitleaks(raw) {
    const rows = Array.isArray(raw) ? raw : [];
    return rows.map(item => ({
        rule: String(item.RuleID || item.rule || ''),
        file: publicPath(item.File || item.file || ''),
        line: Number(item.StartLine || item.line || 0),
        commit: String(item.Commit || item.commit || ''),
    }));
}

function osvSeverity(vuln, group) {
    const db = (vuln && vuln.database_specific) || {};
    if (db.severity) return String(db.severity);
    if (group && group.max_severity) return String(group.max_severity);
    return '';
}

function reduceOsv(raw) {
    const findings = [];
    const results = (raw && raw.results) || [];
    for (const result of results) {
        const source = (result.source && result.source.path) || '';
        for (const pkg of result.packages || []) {
            const info = pkg.package || {};
            const groups = pkg.groups || [];
            const vulns = pkg.vulnerabilities || [];
            const byId = new Map(vulns.map(v => [v.id, v]));
            const ids = groups.length
                ? groups.flatMap(g => g.ids || [])
                : vulns.map(v => v.id);
            const seen = new Set();
            for (const id of ids) {
                if (!id || seen.has(id)) continue;
                seen.add(id);
                const vuln = byId.get(id) || {};
                const group = groups.find(g => (g.ids || []).includes(id));
                findings.push({
                    id: String(id),
                    package: String(info.name || ''),
                    version: String(info.version || ''),
                    severity: osvSeverity(vuln, group),
                    source: publicPath(source),
                });
            }
        }
    }
    return findings;
}

function reduceSemgrep(raw) {
    const rows = (raw && raw.results) || [];
    return rows.map(item => ({
        rule: String(item.check_id || ''),
        file: publicPath(item.path || ''),
        line: Number((item.start && item.start.line) || 0),
        severity: String((item.extra && item.extra.severity) || ''),
    }));
}

function reduce(kind, raw) {
    if (kind === 'gitleaks') return reduceGitleaks(raw);
    if (kind === 'osv') return reduceOsv(raw);
    if (kind === 'semgrep') return reduceSemgrep(raw);
    throw new Error(`Unknown scanner kind: ${kind}`);
}

function assertNoSecrets(kind, findings) {
    const banned = ['Secret', 'Match', 'secret', 'match', 'lines', 'snippet', 'Raw', 'raw'];
    for (const row of findings) {
        for (const key of Object.keys(row)) {
            if (banned.includes(key)) {
                throw new Error(`${kind} reduced finding still has ${key}`);
            }
        }
        const blob = JSON.stringify(row);
        if (kind === 'gitleaks' && /"Secret"|"Match"/.test(blob)) {
            throw new Error('gitleaks reduced finding still names a secret field');
        }
    }
}

function main(argv) {
    const [kind, input, output] = argv;
    if (!kind || !input || !output) {
        process.stderr.write('Usage: reduce-findings.js <gitleaks|osv|semgrep> <raw.json> <reduced.json>\n');
        process.exit(2);
    }
    const raw = readJson(input);
    const findings = raw == null ? [] : reduce(kind, raw);
    assertNoSecrets(kind, findings);
    fs.writeFileSync(output, JSON.stringify({ scanner: kind, count: findings.length, findings }, null, 2) + '\n');
}

if (require.main === module) {
    try {
        main(process.argv.slice(2));
    } catch (err) {
        process.stderr.write(String(err && err.stack ? err.stack : err) + '\n');
        process.exit(1);
    }
}

module.exports = { reduce, reduceGitleaks, reduceOsv, reduceSemgrep, assertNoSecrets };
