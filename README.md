# Mr Zealous — Fixed Build

This build fixes:

1. Teams that have not played are no longer counted as losses or played matches.
2. The bowler automatically changes after every completed over (6 and 12 balls). The Bowler button can also be used manually at the end of an over.
3. Completed match data and summaries are saved immediately, and starting a new match keeps all previous matches.
4. The service-worker cache is versioned and old caches are removed so updated JavaScript is loaded instead of an old cached copy.

Static PWA — no npm package required.
