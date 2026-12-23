# Jl. Dipatiukur building footprints — data notice

`bandungOsmDipatiUkurData.ts` is derived from **OpenStreetMap**.

- © OpenStreetMap contributors
- Licensed under the Open Database License (ODbL) 1.0 — https://www.openstreetmap.org/copyright
- The game must show the credit "© OpenStreetMap contributors" somewhere a player can find it
  (for example the credits/about screen).

## What is used

Only numbers derived from building outlines along Jl. Dipatiukur (position along the road, distance from the road,
footprint size, orientation, number of levels where tagged) and a coarse building type. No names, addresses or
imagery are stored.

## What is NOT used

No Google Maps, Google Earth or Street View imagery or geometry is copied into the game. Those services may only be
looked at as visual reference; their terms do not allow extracting imagery or 3D data into another product.

## Regenerating

1. Download buildings and roads for the area from the Overpass API (bbox `-6.9005,107.6105,-6.8830,107.6205`):
   - `way["building"](bbox); out tags geom;`
   - `way["highway"~"^(primary|secondary|tertiary|residential|unclassified|living_street|.*_link)$"](bbox); out tags geom;`
2. `node scripts/gen-osm-dipatiukur.mjs <roads.json> <buildings.json> src/lab3d/bandungOsmDipatiUkurData.ts`

The generator matches real junctions on Jl. Dipatiukur to the game's road nodes and writes road-relative rows, so
buildings follow the game's own road geometry.

## Jalan Sekeloa junction

The two directed street connections and north/south junction ordering are based on OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright): ways [826502328](https://www.openstreetmap.org/way/826502328) and [826502327](https://www.openstreetmap.org/way/826502327). The game-space dimensions and elevation transition are visually estimated for playability, not a measured survey.
