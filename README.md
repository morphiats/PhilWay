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
- If WebGL initialization fails, the independent Canvas city renderer keeps real available street/building detail, actual transit paths and train selection usable.

## Data and limitations

- [SEPTA public API documentation](https://app.septa.org/) and [SEPTA Metro API](https://www3.septa.org/api/v2/): official route KML paths and stop lists (13 Metro services; refresh using `python scripts/update-metro-network.py`) and Regional Rail station locations sampled across the region. Station coverage is not guaranteed complete.
- SEPTA TrainView and TransitViewAll public endpoints report observed vehicles. Rail TrainView does not include an observation timestamp, so the client shows when the feed was fetched rather than implying measurement time. Metro services without GPS may have no vehicle markers when the trip feed lacks reliable bracketing predictions; no manufactured estimates.
- SEPTA GTFS realtime feeds provide trip predictions and alerts. Predictions are not schedules or guarantees. Offline or unmatched predictions are not extrapolated; no full door-to-door routing, address search, or trip guarantee.
- Regional Rail alignment is contextual OpenStreetMap rail geometry rather than verified SEPTA service-specific route paths. Complete bus stops and route paths are not yet included.
- Map data © OpenStreetMap contributors, OpenFreeMap, OpenMapTiles. MapLibre GL JS uses its bundled worker. City map style and UI are original.
- Older simulation modules remain for existing tests, but the default application does not use them.

## Next milestones

1. Expand Regional Rail station-arrival coverage and service-specific rail paths.
2. Improve tracking estimates as additional trustworthy feed data becomes available.
3. Add route-aware journey planning, saved commutes and accessibility details.

## Cinematic city explorer (2.1)

- The stronger original PhilWay design prioritizes a large interactive map, compact network dock, and vehicle inspector. No competitor UI, code, artwork, map data or train assets were reused.
- MapLibre 5.24.2 is pinned to the established bundled-worker renderer rather than the previous v6 module-worker configuration. Two locally hosted OpenFreeMap starter tiles and a Latin glyph range cover the central downtown area; other tiles load directly from OpenFreeMap, with a cached Philadelphia-only same-origin fallback endpoint at `/api/map-tile`.
- If the interactive WebGL map does not render, the independent Canvas city renderer uses actual OpenStreetMap building footprints and street geometry, and retains pan, zoom, vehicle selection and ride follow controls. Without network tile access, geographic detail is limited to the bundled Center City coverage.
- Original illustrative SEPTA-lettered 3D train vehicles include body panels, windows, route accents, head/tail lights and readable side/roof markings. Train count is shown only when provided by SEPTA. Ride view frames the full known consist and reduces building heights for visibility; underground positions are surface projections, not literal tunnel geometry.
- The city's geographic data is © OpenStreetMap contributors (ODbL), OpenFreeMap and OpenMapTiles. See `public/maps/README.md` for source snapshot and font information. The SEPTA name identifies the transit provider; PhilWay is independent and does not claim official affiliation.
- Rebuild the two local city tiles with `node scripts/update-city-tiles.mjs` and update their source attribution date.
- No production release should be considered verified until the Vercel deployment has been opened successfully; local tests cover both renderer availability and degraded/offline geography, not every Safari device.

## Live-first cinematic rides

The opening experience now chooses a reported train from the actual SEPTA feed near Center City and opens a close-up following view. Explore map returns to the network overview; Next train switches to another available vehicle. No simulated vehicle is shown when the live feed is empty. Positions animate only between received points, not beyond them.

The default Canvas renderer includes illustrative original SEPTA-lettered silver cars with blue/red stripes, roof equipment, cab windows, doors and lights. At close range the renderer aligns Regional Rail artwork to nearby real OpenStreetMap rail centerlines when available, while preserving the source coordinate for feed data and overview markers. Nearby building cutaways and reduced heights expose train views without pretending that underground and station-covered tracks are literal surface geometry. Equipment artwork, track alignment, and unreported formations are illustrative rather than certified rolling-stock or track-level data.
