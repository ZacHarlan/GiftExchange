'use strict';
// Join a relative path onto a root and refuse anything that would leave that root.
// Callers pass names from git, manifests, or test fixtures; those still have to
// stay inside the tree they belong to.

const path = require('path');

function joinUnder(root, rel) {
    const piece = String(rel).replace(/\0/g, '');
    if (piece.indexOf('..') !== -1) {
        throw new Error(`path escapes root: ${piece}`);
    }
    const resolved = path.resolve(root, piece);
    const base = path.resolve(root);
    if (resolved !== base && resolved.indexOf(base + path.sep) !== 0) {
        throw new Error(`path escapes root: ${piece}`);
    }
    return resolved;
}

module.exports = { joinUnder };
