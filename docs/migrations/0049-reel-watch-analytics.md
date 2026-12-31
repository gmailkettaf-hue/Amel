# Migration 0049 — Reel watch analytics

- Adds anonymous playback sessions owned by Reels, with server timestamps and bounded watch-time accumulation.
- The client reports media timeline position and duration; the Worker caps each accepted increment by elapsed server time (15 seconds maximum) and enforces a 4-second minimum event interval.
- Completion requires both server-accumulated watch time and media position to reach 85% of reported duration. Backward timeline movement is counted as a replay.
- No account ID, raw IP, or user-agent is persisted. These are quality analytics, not fraud-proof billing or ranking signals.
- Old sessions are pruned opportunistically on session creation after 30 days.
- Apply in staging only after CI and the preceding poster migration are verified. No production migration is included.
