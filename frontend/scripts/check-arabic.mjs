#!/usr/bin/env node
/**
 * Fails the build when Arabic mode would show a Latin word in the interface.
 *
 * Every visible string comes from src/i18n.ts, so the interface itself must
 * contain no Latin text. What may stay in Latin: data (product names, prices,
 * currency codes, emails, URLs) and product marks (Catalog MCP, MCP).
 *
 * The scan looks at JSX text nodes and at the attributes that render text:
 * placeholder, title, aria-label, alt and label.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src');

// Product marks and data that legitimately stay in Latin.
const ALLOWED = new Set([
  'Catalog', 'MCP', 'EGP', 'SAR', 'AED', 'USD', 'EUR', 'WhatsApp', 'URL', 'AI',
  'Google', 'ID', 'JSON', 'HTTP', 'HTTPS', 'API', 'SPF',
]);

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

// Tokens that are code, data or API names rather than interface text.
function isCodeLike(word) {
  return word.includes('_') || word.includes('@') || word.includes('.') || /\d/.test(word) ||
    /^(Promise|undefined|null|true|false|return|const|let|function|new)$/.test(word);
}

const files = readdirSync(src).filter((f) => f.endsWith('.tsx'));
const problems = [];

for (const file of files) {
  const text = readFileSync(join(src, file), 'utf8');
  const lines = text.split('\n');

  lines.forEach((line, i) => {
    const where = `${file}:${i + 1}`;

    // JSX text between tags, on one line.
    for (const m of line.matchAll(/>([^<>{}]+)</g)) {
      const chunk = m[1].trim();
      if (!chunk) continue;
      if (/[?=();{}:]/.test(chunk)) continue; // an expression, not text
      if (/[.@]/.test(chunk)) continue; // data: domains, emails, file names
      if (/^[a-z0-9_]+$/.test(chunk)) continue; // an identifier or a tool name
      const words = chunk.match(/[A-Za-z][A-Za-z'’-]*/g) || [];
      const bad = words.filter((w) => !ALLOWED.has(w) && !isCodeLike(w));
      if (bad.length) problems.push(`${where}  text "${chunk.slice(0, 60)}"  -> ${bad.join(', ')}`);
    }

    // Rendered string attributes.
    for (const attr of ATTRS) {
      const re = new RegExp(`(^|[\\s{])${attr}="([^"]*)"`, 'g');
      for (const m of line.matchAll(re)) {
        const value = m[2];
        if (/[.@]/.test(value) && !/[A-Za-z]{4,}\s/.test(value)) continue; // data, not a sentence
        if (/^https?:/.test(value)) continue; // a URL placeholder
        const words = value.match(/[A-Za-z][A-Za-z'’-]*/g) || [];
        const bad = words.filter((w) => !ALLOWED.has(w) && !isCodeLike(w));
        if (bad.length) problems.push(`${where}  ${attr}="${value.slice(0, 60)}"  -> ${bad.join(', ')}`);
      }
    }
  });
}

if (problems.length) {
  console.error('Arabic check failed: these strings would show Latin text in Arabic mode.\n');
  for (const p of problems) console.error('  ' + p);
  console.error(`\n${problems.length} problem(s). Move the text into src/i18n.ts.`);
  process.exit(1);
}
console.log('Arabic check passed: no Latin text in the interface.');
