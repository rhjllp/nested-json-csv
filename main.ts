// Fastest Nested JSON Flattener to Dotted CSV — make.fun entry.
// Reads a JSON array of objects from /input/<id>.in, flattens nested plain
// objects into dotted columns, keeps arrays as compact JSON, sorts columns
// lexicographically (UTF-16 code-unit order, the platform default), and
// writes RFC 4180 CSV to /output/<id>.out. One parse, one walk per row,
// one output string: the CPU clock is the score, so nothing runs twice.

import { readdirSync, readFileSync, writeFileSync, mkdirSync, chmodSync } from "node:fs";
import { join } from "node:path";

const NEEDS_QUOTE = /[",\n\r]/;

function field(text) {
  return NEEDS_QUOTE.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

function flattenInto(value, prefix, row, columns) {
  for (const key of Object.keys(value)) {
    const name = prefix === "" ? key : prefix + "." + key;
    const v = value[key];
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      flattenInto(v, name, row, columns);
    } else {
      columns.add(name);
      if (v === null) row[name] = "";
      else if (Array.isArray(v)) row[name] = JSON.stringify(v);
      else if (typeof v === "string") row[name] = v;
      else row[name] = String(v);
    }
  }
}

function convert(text) {
  const data = JSON.parse(text);
  // Even an empty array writes its (empty) header line: one LF, not zero bytes.
  if (!Array.isArray(data) || data.length === 0) return "\n";
  const columns = new Set();
  const rows = new Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const row = Object.create(null);
    const item = data[i];
    if (item !== null && typeof item === "object" && !Array.isArray(item)) {
      flattenInto(item, "", row, columns);
    }
    rows[i] = row;
  }
  const names = [...columns].sort();
  const lines = new Array(rows.length + 1);
  lines[0] = names.map(field).join(",");
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const cells = new Array(names.length);
    for (let j = 0; j < names.length; j++) {
      const v = row[names[j]];
      cells[j] = v === undefined ? "" : field(v);
    }
    lines[i + 1] = cells.join(",");
  }
  return lines.join("\n") + "\n";
}

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
for (const name of readdirSync(inDir).sort()) {
  if (!name.endsWith(".in")) continue;
  const text = readFileSync(join(inDir, name), "utf8");
  const target = join(outDir, name.slice(0, -3) + ".out");
  writeFileSync(target, convert(text));
  chmodSync(target, 0o644);
}
