# PhilWay — Philadelphia in motion

An independent, map-first transit explorer using a dark city map, SEPTA public feeds and official route paths. Not affiliated with SEPTA; not a guaranteed trip planner.

## Run locally

Node.js 22.12+ (or 24), npm, and internet access to SEPTA and OpenFreeMap are required.

```sh
npm ci
npm run dev
npm test
npm run lint
npm run build
npm run preview
```

Both Vite dev and preview serve the same `/api/fleet` handler that Vercel uses. A preview deployment can be made using `vercel deploy` from the feature branch; no environment variables or paid map key are required.

## Explore

- Dark vector city basemap, terrain-level building extrusions, actual Metro/trolley route geometry, street/station labels, city/region and 2D/3D views.
- Search route names, Metro and Regional Rail stations, and reported vehicles; select a vehicle for its reported next stop and follow mode.
- System filters for Metro, trolley, Regional Rail and buses; buses are excluded from the default rail-focused view.
- Live service notices and upcoming predicted Metro/Rail arrivals where the public trip feed and station identifiers match.
- Vehicle symbols distinguish GPS-reported positions (solid) from positions estimated between usable consecutive stop times (hollow). Rail car count is shown only when provided. Unknown formations are drawn as representative single vehicles.
- Polling every 20 seconds; client removes positions after 90 seconds without a new response. Stale individual GPS and GTFS records are filtered on the server. No simulation is shown as live.
- If WebGL or map style initialization fails, the geographic route diagram stays available, without street/building detail.

## Data and limitations

- [SEPTA public API documentation](https://app.septa.org/) and [SEPTA Metro API](https://www3.septa.org/api/v2/): official route KML paths and stop lists (13 Metro services; refresh using `python scripts/update-metro-network.py`) and Regional Rail station locations sampled across the region. Station coverage is not guaranteed complete.
- SEPTA TrainView and TransitViewAll public endpoints report observed vehicles. Rail TrainView does not include an observation timestamp, so the client shows when the feed was fetched rather than implying measurement time. Metro services without GPS may have no vehicle markers when the trip feed lacks reliable bracketing predictions; no manufactured estimates.
- SEPTA GTFS realtime feeds provide trip predictions and alerts. Predictions are not schedules or guarantees. Offline or unmatched predictions are not extrapolated; no full door-to-door routing, address search, or trip guarantee.
- Regional Rail alignment is contextual OpenStreetMap rail geometry rather than verified SEPTA service-specific route paths. Complete bus stops and route paths are not yet included.
- Map data © OpenStreetMap contributors, OpenFreeMap, OpenMapTiles. MapLibre GL JS worker is bundled via Vite. City map style and UI are original.
- Older simulation modules remain for existing tests, but the default application does not use them.

## Next milestones

1. Expand Regional Rail station-arrival coverage and service-specific rail paths.
2. Improve tracking estimates as additional trustworthy feed data becomes available.
3. Add route-aware journey planning, saved commutes and accessibility details.
