#!/usr/bin/env node
// Pi's footer CH is the cache hit rate of your last turn. How far is that from your whole sessions?
// Reads your local Pi session logs. Changes nothing, sends nothing, prints totals only (no paths, no content).
//
//   node pi-cache-check.mjs [--session-dir DIR] [--min-turns 10]      (Node 22.19+, same as Pi)
//
// Counts assistant turns only. Each log file is one session, so forks repeat the history they share.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { parseArgs } from "node:util";

const fail = (why) => { console.error(why); process.exit(1); };
let args;
try { args = parseArgs({ options: { "session-dir": { type: "string" }, "min-turns": { type: "string", default: "10" } } }).values; }
catch { fail("Usage: node pi-cache-check.mjs [--session-dir DIR] [--min-turns 10]"); }
const minTurns = Number(args["min-turns"]);
if (args["session-dir"]?.trim() === "") fail("--session-dir needs a folder.");
const agentDir = process.env.PI_CODING_AGENT_DIR || path.join(os.homedir(), ".pi", "agent");
const dir = (args["session-dir"] || process.env.PI_CODING_AGENT_SESSION_DIR || path.join(agentDir, "sessions")).replace(/^~(?=$|[\\/])/, os.homedir());
if (!Number.isInteger(minTurns) || minTurns < 1) fail("--min-turns needs a whole number above 0.");

async function readSession(file) {
	const s = { turns: 0, read: 0, miss: 0, readCost: 0, missCost: 0, unpriced: false, makers: new Set(), last: null };
	let parsed = 0;
	for await (const line of readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
		let entry;
		try { entry = JSON.parse(line); } catch { continue; }
		parsed++;
		const m = entry?.message;
		if (entry?.type !== "message" || m?.role !== "assistant" || !m.usage) continue;
		const read = m.usage.cacheRead || 0, miss = (m.usage.input || 0) + (m.usage.cacheWrite || 0);
		s.last = read + miss ? read / (read + miss) : null; // Pi also clears CH after a turn with no prompt tokens
		if (!(read + miss)) continue;
		const cost = m.usage.cost || {}, readCost = cost.cacheRead || 0, missCost = (cost.input || 0) + (cost.cacheWrite || 0);
		if (["input", "cacheRead", "cacheWrite"].some((k) => m.usage[k] > 0 && !(cost[k] > 0))) s.unpriced = true;
		s.turns++; s.read += read; s.miss += miss; s.readCost += readCost; s.missCost += missCost;
		s.makers.add(/claude/i.test(m.model) ? "Claude" : /gpt/i.test(m.model) ? "GPT" : "Other");
	}
	if (!parsed) return "unreadable";
	if (s.turns < minTurns) return "short";
	if (!s.read || !s.miss || s.last === null) return "nothing to compare";
	const total = s.read + s.miss;
	// The guess: the last turn's rate for every prompt token, at this session's own average cached and uncached prices.
	const guess = total * (s.last * (s.readCost / s.read) + (1 - s.last) * (s.missCost / s.miss));
	const group = s.unpriced ? "Missing or incomplete prices (local models, for example)" : s.makers.size > 1 ? "Mixed models" : `${[...s.makers][0]} only`;
	return { group, last: 100 * s.last, whole: (100 * s.read) / total, ratio: s.unpriced ? null : (s.readCost + s.missCost) / guess };
}

const median = (a) => {
	const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
	return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
function report(name, all) {
	if (!all.length) return;
	console.log(`\n${name}: ${all.length} session${all.length > 1 ? "s" : ""}`);
	console.log(`  last turn (footer CH)   ${median(all.map((s) => s.last)).toFixed(1)}%`);
	console.log(`  whole session           ${median(all.map((s) => s.whole)).toFixed(1)}%`);
	const r = all.map((s) => s.ratio).filter((x) => x !== null);
	if (r.length) console.log(`  recorded input cost     ${median(r).toFixed(2)}x a guess from the footer (higher in ${r.filter((x) => x > 1 + 1e-12).length} of ${r.length})`);
}

let files;
try { files = fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".jsonl")); }
catch (e) { fail(`Couldn't read the session folder (${e.code}). Point to it with --session-dir.`); }
const sessions = [], skipped = {};
for (const f of files) {
	let s;
	try { s = await readSession(path.join(dir, f)); } catch { s = "unreadable"; }
	if (typeof s === "string") skipped[s] = (skipped[s] || 0) + 1; else sessions.push(s);
}
console.log(`${files.length} Pi logs, ${sessions.length} sessions with ${minTurns}+ turns. Every number is a median.`);
report("All sessions with a price on every turn", sessions.filter((s) => s.ratio !== null));
for (const g of [...new Set(sessions.map((s) => s.group))].sort()) report(g, sessions.filter((s) => s.group === g));
const why = Object.entries(skipped).map(([k, n]) => `${n} ${k}`).join(", ");
if (why) console.log(`\nSkipped: ${why}.`);
if (sessions.some((s) => s.ratio !== null)) console.log("\nThe guess uses your last turn's rate for every prompt token. Pi's own $ total already counts every turn.");
