# Dipatiukur and Dago building footprints — data notice

`bandungOsmDipatiUkurData.ts` and `bandungDistrictFootprints.ts` are derived from **OpenStreetMap**.

- © OpenStreetMap contributors
- Licensed under the Open Database License (ODbL) 1.0 — https://www.openstreetmap.org/copyright
- The game must show the credit "© OpenStreetMap contributors" somewhere a player can find it
  (for example the credits/about screen).

## What is used

The original DU frontage rows use road-relative measurements. The district layer stores OSM way IDs,
projected centre, size, orientation, tagged floor count and a coarse type. Buildings are simplified to
area-adjusted oriented rectangles. Heights without level tags, roof styles, colours, infill and named
storefront details are estimates. The two datasets share one placement pass with reserved sites,
sidewalks, gardens and access paths.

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

## Regenerating the district layer

Export the Overpass response as `district.json` using this query (snapshot 2026-12-26).

```
[out:json][timeout:75][bbox:-6.9000,107.6115,-6.8845,107.6205];
(way[building];way[highway];way[leisure];way[amenity=parking];);
out tags geom;
```

Run `python scripts/gen-bandung-district.py district.json src/lab3d/bandungDistrictFootprints.ts`
with NumPy, SciPy and Shapely 2.1. The tie points in the generator match OSM junctions to
the in-game north-up grid. Recheck them when changing the road network.
