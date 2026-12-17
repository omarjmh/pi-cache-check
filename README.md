# pi-cache-check

In the [Pi](https://github.com/earendil-works/pi) coding agent, `CH` in the footer is the prompt cache hit rate of your latest turn. It isn't the rate for the whole session. That's [on purpose](https://github.com/earendil-works/pi/blob/c88b09a39bf6a519f1436f9b90e39d664afea781/packages/coding-agent/src/modes/interactive/components/footer.ts#L130-L133), and the `$` total next to it already counts every turn. But it's easy to see 99% and assume the whole session was like that. I did.

## Check your own sessions

```
node pi-cache-check.mjs
```

It reads your local Pi logs and prints medians. It changes nothing, sends nothing, and never prints paths or message content. Needs Node 22.19 or newer.

It compares the input cost Pi recorded with what you'd guess if your last turn's `CH` applied to the whole session. Only sessions with a price on every assistant turn get a cost comparison.

Mine, on Dec 17, 2026: last turn 99.7%, whole session 94.7%, and input cost 1.76x the guess. It was higher in 72 of 74 sessions. Many of those looked like tasks my agents kicked off.

## See it in Pi

Save `session-cache-rate.ts` as `~/.pi/agent/extensions/session-cache-rate.ts` and run `/reload`. It adds a line like `session CH94.7%` under the footer.

Thanks to p1necone, who [pointed this out on Hacker News](https://news.ycombinator.com/item?id=50898245).
