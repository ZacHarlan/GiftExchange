#!/usr/bin/env node
// Write a markdown findings table for a GitHub Actions job summary.
'use strict';

const fs = require('fs');

function load(file) {
    if (!file || !fs.existsSync(file)) return { scanner: '', count: 0, findings: [] };
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function cell(value) {
    return String(value == null ? '' : value).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function table(kind, findings) {
    if (!findings.length) return '_No findings._\n';
    if (kind === 'gitleaks') {
        const lines = ['| Rule | File | Line | Commit |', '|---|---|---:|---|'];
        for (const row of findings) {
            lines.push(`| ${cell(row.rule)} | ${cell(row.file)} | ${cell(row.line)} | ${cell(row.commit)} |`);
        }
        return lines.join('\n') + '\n';
    }
    if (kind === 'osv') {
        const lines = ['| ID | Package | Version | Severity | Source |', '|---|---|---|---|---|'];
        for (const row of findings) {
            lines.push(`| ${cell(row.id)} | ${cell(row.package)} | ${cell(row.version)} | ${cell(row.severity)} | ${cell(row.source)} |`);
        }
        return lines.join('\n') + '\n';
    }
    const lines = ['| Rule | File | Line | Severity |', '|---|---|---:|---|'];
    for (const row of findings) {
        lines.push(`| ${cell(row.rule)} | ${cell(row.file)} | ${cell(row.line)} | ${cell(row.severity)} |`);
    }
    return lines.join('\n') + '\n';
}

function markdown(kind, report) {
    const title = kind === 'gitleaks' ? 'Gitleaks' : kind === 'osv' ? 'OSV-Scanner' : 'Semgrep';
    return `## ${title} findings (${report.count || 0})\n\n${table(kind, report.findings || [])}`;
}

function main(argv) {
    const [kind, input] = argv;
    if (!kind || !input) {
        process.stderr.write('Usage: summarize.js <gitleaks|osv|semgrep> <reduced.json>\n');
        process.exit(2);
    }
    process.stdout.write(markdown(kind, load(input)));
}

if (require.main === module) {
    main(process.argv.slice(2));
}

module.exports = { markdown, table, load };
