# व्यापार रत्न research website requirements

Preserve existing routes, styling and Swiss Ephemeris/Lahiri engine. The user owns date, time and location selection. GitHub Pages publishes from gh-pages; pushing main alone is not publication.

## NIFTY Daily Swing Research correction

The #nifty-swings page must compare a chosen Swiss/Lahiri date-time snapshot against actual one-minute records in NIFTY_50_1MIN_2015_2026_panchang_updated.xlsx. This page is historical research, not a generic category-frequency dashboard.

- Audit every original row; retain exact file OHLC and nine planetary longitudes as float64, without rounding/interpolation. Excluded invalid rows must be accounted for.
- Search every eligible historical minute, with progress and cancellation. Historical timestamps must precede the decision timestamp; exclude the entire same IST calendar day to prevent self-matching and outcome leakage.
- Gate candidates by explicit user-controlled Moon degree tolerance (initially 0.01 degrees). Never silently widen it. Distinguish rejected nearest diagnostics from accepted matches.
- Rank one best minute per distinct historical date using remaining planets' nakshatra/pada agreement and all-nine circular angular distance; show actual historical date/time and exact per-planet differences. Similarity is a geometric score, not probability or measured accuracy.
- Show selected historical day's actual OHLC curve and highlighted matching minute. Show user-controlled small/large swing thresholds, start/end/pivot and confirmation time. Terminal unfinished swing must be marked unconfirmed. Missing minutes break continuous legs.
- Show planetary degree/pada/rashi changes and angular relationships observed in minute records at swing times. Do not call minute observations exact Swiss event searches or market causation.
- Paginate all minute records; allow complete selected-day CSV export. Do not silently present only the largest 500 swings as complete coverage.
- Live refers to current Swiss astronomy; no real-time NIFTY price feed is connected. No synthetic future candles, technical indicator dataset, market API or replacement history may be introduced.
- Test matching, wraparound, no-match state, chronology, distinct-date ranking, gaps and swing semantics. Verify production bundle and data are served by public GitHub Pages after deployment.
