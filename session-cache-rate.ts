// Pi's footer "CH" is the cache hit rate of the latest turn.
// Shows cumulative CH using the footer's usage categories.
// Refreshes on session start, turn end, compaction and tree navigation.
// Background cache warming appears on the next refresh.
// Save as ~/.pi/agent/extensions/session-cache-rate.ts, then run /reload.
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

type Usage = { input: number; cacheRead: number; cacheWrite: number };

export default function (pi: ExtensionAPI) {
	const update = (_event: unknown, ctx: ExtensionContext) => {
		let cached = 0;
		let total = 0;
		for (const entry of ctx.sessionManager.getEntries()) {
			const source = entry.type === "message" ? entry.message : entry;
			const usage = (source as { usage?: Usage }).usage;
			if (!usage) continue;
			cached += usage.cacheRead;
			total += usage.input + usage.cacheRead + usage.cacheWrite;
		}
		ctx.ui.setStatus("session-cache-rate", total ? `session CH${((100 * cached) / total).toFixed(1)}%` : undefined);
	};
	pi.on("session_start", update);
	pi.on("turn_end", update);
	pi.on("session_compact", update);
	pi.on("session_tree", update);
}
