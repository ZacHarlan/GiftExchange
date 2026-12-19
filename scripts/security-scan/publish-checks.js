#!/usr/bin/env node
// Publish the three findings check runs. Needs checks:write on the workflow token.
'use strict';

const fs = require('fs');

const CHECKS = [
    { kind: 'gitleaks', name: 'Gitleaks Findings', fileEnv: 'GITLEAKS_REDUCED' },
    { kind: 'osv', name: 'OSV-Scanner Findings', fileEnv: 'OSV_REDUCED' },
    { kind: 'semgrep', name: 'Semgrep Findings', fileEnv: 'SEMGREP_REDUCED' },
];

function load(file) {
    if (!file || !fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function conclusionFor(report, jobResult) {
    if (jobResult && jobResult !== 'success') return 'failure';
    if (!report) return 'failure';
    return report.count > 0 ? 'failure' : 'success';
}

async function createCheck({ token, repo, sha, name, conclusion, title, summary }) {
    const res = await fetch(`https://api.github.com/repos/${repo}/check-runs`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            name,
            head_sha: sha,
            status: 'completed',
            conclusion,
            output: { title, summary: summary.slice(0, 65000) },
        }),
    });
    if (!res.ok) {
        const body = await res.text();
        throw new Error(`Failed to publish ${name}: ${res.status} ${body}`);
    }
}

async function main() {
    const token = process.env.GITHUB_TOKEN;
    const repo = process.env.GITHUB_REPOSITORY;
    const sha = process.env.CHECK_SHA || process.env.GITHUB_SHA;
    if (!token || !repo || !sha) {
        throw new Error('GITHUB_TOKEN, GITHUB_REPOSITORY and CHECK_SHA/GITHUB_SHA are required');
    }
    const summarize = require('./summarize.js');
    for (const check of CHECKS) {
        const report = load(process.env[check.fileEnv]);
        const jobResult = process.env[`${check.kind.toUpperCase()}_JOB_RESULT`] || process.env[`${check.kind}_JOB_RESULT`];
        const conclusion = conclusionFor(report, jobResult);
        const count = report ? report.count : 0;
        const title = report
            ? `${check.name}: ${count} finding${count === 1 ? '' : 's'}`
            : `${check.name}: scanner did not produce a reduced report`;
        const summary = report
            ? summarize.markdown(check.kind, report)
            : 'The scanner job did not upload a reduced report.';
        await createCheck({ token, repo, sha, name: check.name, conclusion, title, summary });
        process.stdout.write(`Published ${check.name} (${conclusion})\n`);
    }
}

if (require.main === module) {
    main().catch(err => {
        process.stderr.write(String(err && err.stack ? err.stack : err) + '\n');
        process.exit(1);
    });
}

module.exports = { CHECKS, conclusionFor, load };
