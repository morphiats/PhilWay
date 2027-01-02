# PhilWay — Philadelphia in Motion

A dark, map-first Philadelphia transit exploration experience. This iteration is a demonstration, **not a live trip planner or an official SEPTA service**.

## Run locally

Use Node.js 22.12+ (or Node.js 24) and npm.

```sh
npm ci
npm run dev
npm test
npm run lint
npm run build
npm run preview
```

## Explore

- Filter the three simplified demo corridors and select any of the six simulated vehicles.
- Choose Map for the OpenFreeMap street basemap or Diagram for the built-in canvas view. If map initialization fails or times out, the diagram remains interactive.
- Select a station to focus the street map or highlight the station in the diagram. Overview resets the geographic view.
- On the street map, select a vehicle and choose Ride, Top, Side or Free. Dragging or zooming manually releases the follow camera.
- Pause and resume movement or adjust playback speed. These settings affect only the simulation.

## Architecture and known limits

- React / Vite: responsive interface and playback controls.
- MapLibre GL JS 6: pitched street map, colored route layers, extruded demo vehicles, and an optional building layer. The worker is bundled by Vite and explicitly registered with MapLibre.
- Canvas network diagram: a dependency-free fallback; simplified geographic layout, no basemap or camera fly-through.
- The simulation engine owns position and movement independently of map rendering.
- `api/septa.js` is the existing Vercel SEPTA proxy. It is **not yet connected to the vehicle visualization**. Do not interpret demo vehicle numbers, speeds, checkpoint labels, paths or arrival information as actual SEPTA observations.
- The current corridor coordinates are approximate, limited to central Philadelphia and are not authoritative track geometry. Replace with validated GTFS route shapes and real-time fleet data before representing the map as live.
- The geographic map requires WebGL 2 and access to OpenFreeMap's style and tiles. The diagram works without either.

## Next milestones

1. Normalize and validate real SEPTA feeds and official route geometries.
2. Implement polling, timestamps, freshness, position interpolation and explicit unavailable/stale states.
3. Expand the network and add arrival boards and service advisories.
4. Validate map performance and accessibility on mobile devices.

Map data/tiles: see the street map attribution. PhilWay is an independent project.
