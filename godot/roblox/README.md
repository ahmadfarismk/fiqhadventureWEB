# Roblox models (Daniel)

3D models exported from the Roblox place "Fiqh Adventure : Dunia UPKK" so the web edition looks like the Roblox game. `roblox_models.gd` places them; `world.gd` calls `RobloxModels.build(W)` after the buildings and before the trees.

## Licensing: our own assets only

The exporter opens meshes and textures through Studio's `AssetService`, which only opens assets our team uploaded. Third-party Creator Store meshes (the school, the shops, the trees, the jetty deck, the soccer-field unions) are never exported. Where a model used one, the builder draws a simple stand-in (pitch lines, goal frames, fountain water discs) or the procedural Godot version stays.

## Models

| file | from Roblox | where | notes |
|---|---|---|---|
| `padang.glb` | `Soccer  field` | `Map.PLACES.padang`, scaled to fit 36 x 26 m | replaces the procedural lines and goals (`terrain.gd _padang`); lines and goals are stand-ins for third-party unions |
| `fountain.glb` | `Fountain` | open grass west of the masjid road (-22, -32) | water bowls are stand-ins for unions |
| `torre_reloj.glb` | `Landmark_Roundabout/TorreReloj` | open grass east of the masjid road (24, -18) | 33.7k triangles, 2.1 MB |
| `feri.glb` | `JetiMusafir/Feri` | moored beside the jeti on the tasik | no collider |

Scale: 1 stud = 0.28 m, so a Roblox avatar (5 studs) matches the 1.4 m child avatar. Each model's origin is the footprint centre at its lowest point.

## Not swapped yet (needs a map decision)

- **Masjid**: the Roblox masjid's main building is about 85 x 52 m, but `Map.PLACES.masjid` is 36 x 30 m. The Godot masjid also carries the saf, mimbar and interior shots. A building-only export (`masjid_bangunan.glb`, 43k triangles, 7 textures) is ready outside the repo.
- **Houses**: the Roblox kampung house is 18 x 8 m with no interior, but the Godot houses (10 x 8 m slots) are walk-in, with the katil and claimable rooms.
- **Tempat wuduk**: the Roblox pavilion (12.4 x 13.3 m) has its own taps. The `wudukPaip` points and `paip_nodes()` would have to move to match it.

## Re-exporting

Run `tools/fx_export.luau` in Studio through the MCP, then `fx_build.py collect` and `fx_build.py build <name> [--include RE] [--exclude RE] [--as NAME]`. Each build also writes `<name>.json` with the size, the triangle count, missing (non-owned) assets and invisible marker parts, with positions in metres.
