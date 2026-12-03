"""
Reroutes all POIs in data/map-data.json directly on the exact rendered OSM road graph
using segment-projection snapping, AND completes local Bandung OSM road geometry
around TeTangGa Bandung:
  - Connects the north & south OSM stubs of Jl. Muararajeun Baru into one continuous road
    running slightly east of TeTangGa Bandung (matching the real Google Maps geometry where
    TeTangGa Bandung sits tucked in on the west side of Jl. Muararajeun Baru).
  - Keeps a clean entrance stem from TeTangGa Bandung out onto Jl. Muararajeun Baru so:
      * Going to Masjid Al Hikmah (south-southeast): exits east onto Jl. Muararajeun Baru,
        then turns RIGHT heading south along Jl. Muararajeun Baru!
      * Going to Jl. Terusan Ciliwung / Ciliwung / Supratman: exits east onto Jl. Muararajeun Baru,
        then turns LEFT heading north toward Jl. Terusan Ciliwung!
  - Names the unnamed OSM segment along Jl. Terusan Ciliwung.
  - Prunes far-away unnamed alleys/footpaths to keep SVG super lightweight & crisp on mobile.
"""
import heapq
import json
import math
from collections import defaultdict
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "config.json"
EXCEL_PATH = ROOT / "daftar_POI.xlsx"
JSON_PATH = ROOT / "data" / "map-data.json"
JS_PATH = ROOT / "data" / "map-data.js"


def load_config():
    if CONFIG_PATH.exists():
        return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    return {}


def point_seg_project(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    len2 = dx * dx + dy * dy
    if len2 < 1e-9:
        return ax, ay, 0.0, math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len2))
    qx, qy = ax + t * dx, ay + t * dy
    return qx, qy, t, math.hypot(px - qx, py - qy)


def patch_local_osm_roads(roads, home, px_per_m, apply_tetangga_patch=True):
    """
    1. If apply_tetangga_patch is True (for TeTangGa Bandung), connect north & south OSM stubs
       of Jl. Muararajeun Baru into a complete street and name Jl. Terusan Ciliwung.
    2. Prune distant unnamed alleys/paths so SVG stays ultra-lightweight.
    """
    hx, hy = home["x"], home["y"]

    if apply_tetangga_patch:
        north_stub = None
        south_stub = None
        for r in roads:
            if r.get("name", "").lower() == "jl. muararajeun baru":
                avg_y = sum(p[1] for p in r["pts"]) / len(r["pts"])
                if avg_y < hy:
                    north_stub = r
                else:
                    south_stub = r

        north_junc = None
        south_junc = None
        if north_stub:
            p_n = min(north_stub["pts"], key=lambda p: p[1])
            north_junc = [round(p_n[0], 2), round(p_n[1], 2)]
        if south_stub:
            p_s = max(south_stub["pts"], key=lambda p: p[1])
            south_junc = [round(p_s[0], 2), round(p_s[1], 2)]

        if north_junc and south_junc:
            nx, ny = north_junc
            sx, sy = south_junc
            t_gate = max(0.2, min(0.8, (hy - ny) / ((sy - ny) or 1.0)))
            gx = round(nx + (sx - nx) * t_gate, 2)
            gy = round(ny + (sy - ny) * t_gate, 2)
            if gx - hx < 4.5:
                gx = round(hx + 6.0, 2)

            north_stub["tier"] = "minor"
            north_stub["pts"] = [north_junc, [gx, gy], south_junc]
            roads[:] = [r for r in roads if r is not south_stub]
        elif north_junc:
            nx, ny = north_junc
            gx = round(hx + 6.5, 2)
            gy = round(hy - 1.0, 2)
            sx = round(gx + (gx - nx) * 1.15, 2)
            sy = round(gy + (gy - ny) * 1.15, 2)
            north_stub["tier"] = "minor"
            north_stub["pts"] = [north_junc, [gx, gy], [sx, sy]]

        if north_junc:
            jx, jy = north_junc
            for r in roads:
                if r.get("name", ""):
                    continue
                if any(math.hypot(x - jx, y - jy) < 3.5 for x, y in r["pts"]):
                    r["name"] = "Jl. Terusan Ciliwung"
                    r["tier"] = "medium"

    # Prune far-away unnamed alleys/footpaths (> 420m from Home) to keep SVG fast & clean
    keep_radius_px = 420.0 * px_per_m
    pruned = []
    for r in roads:
        tier = r.get("tier", "minor")
        name = r.get("name", "")
        if not name and tier in ("alley", "path"):
            if not any(math.hypot(x - hx, y - hy) <= keep_radius_px for x, y in r["pts"]):
                continue
        pruned.append(r)

    return pruned


def build_walkable_graph(roads, mode="walk"):
    adj = defaultdict(list)
    node_map = {}
    coords = []
    segments = []  # (u, v, name, tier)

    def get_nid(x, y):
        key = (round(x, 1), round(y, 1))
        if key not in node_map:
            node_map[key] = len(coords)
            coords.append(key)
        return node_map[key]

    for r in roads:
        name = r.get("name", "")
        tier = r.get("tier", "minor")
        pts = r["pts"]
        for i in range(len(pts) - 1):
            u = get_nid(pts[i][0], pts[i][1])
            v = get_nid(pts[i + 1][0], pts[i + 1][1])
            if u == v:
                continue
            d = math.hypot(coords[v][0] - coords[u][0], coords[v][1] - coords[u][1])
            if mode == "drive":
                tier_mult = 1.0 if tier == "major" else (1.12 if tier == "medium" else (1.38 if tier == "minor" else (2.4 if tier == "alley" else 10.0)))
                name_low = name.lower()
                if name_low.startswith("gang ") or name_low.startswith("gg.") or name_low.startswith("gg "):
                    tier_mult *= 2.4
                w = d * tier_mult * (1.0 if name else 1.25)
            else:
                w = d * (1.0 if name else 1.12)
            adj[u].append((v, w, d, name))
            adj[v].append((u, w, d, name))
            segments.append((u, v, name, tier))

    # Bridge tiny pedestrian crossing gaps (<= 5.5px)
    grid = defaultdict(list)
    for idx, (x, y) in enumerate(coords):
        grid[(int(x // 8), int(y // 8))].append(idx)

    for (gx, gy), idxs in list(grid.items()):
        neighbors = []
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                neighbors.extend(grid.get((gx + ox, gy + oy), ()))
        for u in idxs:
            ux, uy = coords[u]
            existing = {e[0] for e in adj[u]}
            for v in neighbors:
                if v <= u or v in existing:
                    continue
                d = math.hypot(coords[v][0] - ux, coords[v][1] - uy)
                if d <= 5.5:
                    adj[u].append((v, d * 1.15, d, ""))
                    adj[v].append((u, d * 1.15, d, ""))

    # Main connected component
    visited = set()
    best_comp = set()
    for u in range(len(coords)):
        if u in visited:
            continue
        comp = set()
        stack = [u]
        while stack:
            cur = stack.pop()
            if cur in visited:
                continue
            visited.add(cur)
            comp.add(cur)
            for nb, *_ in adj[cur]:
                if nb not in visited:
                    stack.append(nb)
        if len(comp) > len(best_comp):
            best_comp = comp

    valid_segments = [s for s in segments if s[0] in best_comp and s[1] in best_comp]
    return coords, adj, valid_segments


def snap_point_to_graph(px, py, address_hint, coords, adj, segments, require_street=None):
    addr_low = (address_hint or "").lower()
    req_low = (require_street or "").lower()
    best = None
    best_score = 1e18

    for u, v, name, tier in segments:
        if req_low and name.lower() != req_low:
            continue
        ax, ay = coords[u]
        bx, by = coords[v]
        qx, qy, t, dist = point_seg_project(px, py, ax, ay, bx, by)
        if not req_low and dist > 90:
            continue
        score = dist
        if name:
            short = name.lower().replace("jl. ", "").replace("jalan ", "").strip()
            if short and short in addr_low and dist < 55:
                score -= 28.0
        else:
            score += 8.0
        if score < best_score:
            best_score = score
            best = (u, v, name, qx, qy, dist)

    if best is None:
        if req_low:
            return snap_point_to_graph(px, py, address_hint, coords, adj, segments, require_street=None)
        u = min(range(len(coords)), key=lambda i: math.hypot(coords[i][0] - px, coords[i][1] - py))
        return u, coords[u][0], coords[u][1]

    u, v, name, qx, qy, _ = best
    nid = len(coords)
    coords.append((round(qx, 2), round(qy, 2)))
    du = math.hypot(qx - coords[u][0], qy - coords[u][1])
    dv = math.hypot(qx - coords[v][0], qy - coords[v][1])
    adj[nid].append((u, du, du, name))
    adj[u].append((nid, du, du, name))
    adj[nid].append((v, dv, dv, name))
    adj[v].append((nid, dv, dv, name))
    return nid, round(qx, 2), round(qy, 2)


def dijkstra_route(src, dst, coords, adj):
    pq = [(0.0, src)]
    dist = {src: 0.0}
    prev = {}
    while pq:
        c, u = heapq.heappop(pq)
        if c > dist.get(u, 1e18):
            continue
        if u == dst:
            break
        for v, w, real_d, name in adj[u]:
            nc = c + w
            if nc < dist.get(v, 1e18):
                dist[v] = nc
                prev[v] = (u, real_d, name)
                heapq.heappush(pq, (nc, v))
    if dst not in prev and dst != src:
        return None

    edges = []
    cur = dst
    while cur != src:
        u, rd, nm = prev[cur]
        edges.append((u, cur, rd, nm))
        cur = u
    edges.reverse()

    pts = [list(coords[src])]
    total_px = 0.0
    named_spans = []

    for u, v, rd, nm in edges:
        pts.append(list(coords[v]))
        s0 = total_px
        total_px += rd
        if nm:
            if named_spans and named_spans[-1]["name"].lower() == nm.lower():
                named_spans[-1]["end"] = total_px
                named_spans[-1]["pts"].append(coords[v])
            else:
                named_spans.append({"name": nm, "start": s0, "end": total_px, "pts": [coords[u], coords[v]]})

    by_name = {}
    for sp in named_spans:
        k = sp["name"].lower()
        span_len = sp["end"] - sp["start"]
        if k not in by_name or span_len > (by_name[k]["end"] - by_name[k]["start"]):
            by_name[k] = sp

    ordered_spans = sorted(by_name.values(), key=lambda x: x["start"])
    street_labels = []
    denom = total_px or 1.0

    for sp in ordered_spans:
        if (sp["end"] - sp["start"]) < 7.0 and len(ordered_spans) > 1:
            continue
        spts = sp["pts"]
        mid = spts[len(spts) // 2]
        p0, p1 = spts[0], spts[-1]
        dx, dy = p1[0] - p0[0], p1[1] - p0[1]
        slen = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / slen, dx / slen
        trigger = min(0.92, max(0.05, (sp["start"] + (sp["end"] - sp["start"]) * 0.22) / denom))
        street_labels.append(
            {
                "name": sp["name"],
                "x": round(mid[0] + nx * 16.0, 1),
                "y": round(mid[1] + ny * 16.0, 1),
                "anchorX": round(mid[0], 1),
                "anchorY": round(mid[1], 1),
                "trigger": round(trigger, 3),
            }
        )

    return pts, total_px, street_labels


def resolve_icon_collisions(pois, home_xy, min_dist=18.5, home_min_dist=22.0):
    """
    Ultra-tight micro-separation ONLY for icons that physically sit on the exact same
    building/corner (< ~55m apart). Keeps ~80% of POIs at 0px offset (exact real location)
    and nudges adjacent pairs just ~6-10px so they sit side-by-side cleanly without leader lines!
    """
    nodes = [
        {"id": "home", "x": home_xy[0], "y": home_xy[1], "ox": home_xy[0], "oy": home_xy[1], "fixed": True}
    ]
    for p in pois:
        nodes.append({"id": p["id"], "x": p["x"], "y": p["y"], "ox": p["x"], "oy": p["y"], "fixed": False})

    for it in range(120):
        moved = False
        for i in range(len(nodes)):
            for j in range(i + 1, len(nodes)):
                a, b = nodes[i], nodes[j]
                dx = b["x"] - a["x"]
                dy = b["y"] - a["y"]
                d = math.hypot(dx, dy)
                req = home_min_dist if (a["fixed"] or b["fixed"]) else min_dist
                if d < req:
                    if d < 0.01:
                        # Deterministic tiny side-by-side angle for same-building pairs
                        dx, dy, d = 1.0, 0.35, 1.059
                    push = (req - d) * 0.52
                    ux, uy = dx / d, dy / d
                    if a["fixed"]:
                        b["x"] += ux * push * 1.6
                        b["y"] += uy * push * 1.6
                    elif b["fixed"]:
                        a["x"] -= ux * push * 1.6
                        a["y"] -= uy * push * 1.6
                    else:
                        a["x"] -= ux * push
                        a["y"] -= uy * push
                        b["x"] += ux * push
                        b["y"] += uy * push
                    moved = True
        # Strong pull back toward exact true coordinates so icons NEVER drift far
        if it < 75:
            for n in nodes:
                if not n["fixed"]:
                    n["x"] += (n["ox"] - n["x"]) * 0.14
                    n["y"] += (n["oy"] - n["y"]) * 0.14
        # Keep clear of the compact @tetangga.bandung pill directly below Home
        for n in nodes:
            if not n["fixed"]:
                if abs(n["x"] - home_xy[0]) < 36 and 10 < (n["y"] - home_xy[1]) < 32:
                    n["y"] = home_xy[1] + 32.5
                    moved = True
        if not moved:
            break

    pos_map = {n["id"]: (round(n["x"], 1), round(n["y"], 1)) for n in nodes}
    for p in pois:
        dx, dy = pos_map[p["id"]]
        p["displayX"] = dx
        p["displayY"] = dy


def sync_excel_text(d):
    """Sync latest Display Name, Deskripsi singkat, and Kategori edits from daftar_POI.xlsx."""
    if not EXCEL_PATH.exists():
        return
    wb = openpyxl.load_workbook(EXCEL_PATH)
    ws = wb.active
    by_url = {}
    for row in list(ws.iter_rows(values_only=True))[1:]:
        if row and row[0] and row[3]:
            by_url[str(row[3]).strip()] = (
                str(row[0]).strip(),
                str(row[1]).strip() if row[1] else "",
                str(row[2]).strip() if row[2] else "",
            )
    updated = 0
    for p in d.get("pois", []):
        rec = by_url.get(p.get("mapsUrl", "").strip())
        if rec:
            name, desc, cat = rec
            if p["displayName"] != name or p["description"] != desc or p["category"] != cat:
                p["displayName"] = name
                p["description"] = desc
                p["category"] = cat
                updated += 1
    if updated:
        print(f"[EXCEL] Synced {updated} updated text/description field(s) from daftar_POI.xlsx")


def main():
    cfg = load_config()
    routing_cfg = cfg.get("routing", {})
    d = json.loads(JSON_PATH.read_text(encoding="utf-8"))
    if cfg:
        d["config"] = cfg
        # Keep meta aligned with config.json
        d["meta"]["title"] = f"Sekitar {cfg.get('propertyName', 'Airbnb')}"
        d["meta"]["igHandle"] = cfg.get("igHandle", d["meta"].get("igHandle", ""))
        d["meta"]["topBarText"] = cfg.get("topBarText", d["meta"].get("topBarText", ""))
        if cfg.get("colors"):
            d["meta"]["brandBlue"] = cfg["colors"].get("primary", d["meta"].get("brandBlue", "#003048"))
            d["meta"]["brandYellow"] = cfg["colors"].get("accent", d["meta"].get("brandYellow", "#FFB804"))

    sync_excel_text(d)
    px_per_m = d["meta"]["pxPerMeter"]
    home = d["home"]

    orig_count = len(d["roads"])
    apply_tb_patch = bool(routing_cfg.get("patchTetanggaBandungOsm", False))
    d["roads"] = patch_local_osm_roads(d["roads"], home, px_per_m, apply_tetangga_patch=apply_tb_patch)
    print(f"[ROADS] Processed local roads (patch_tb={apply_tb_patch}) | {orig_count} -> {len(d['roads'])} crisp roads")

    route_mode = routing_cfg.get("mode", "walk")
    base_coords, base_adj, base_segments = build_walkable_graph(d["roads"], mode=route_mode)
    req_street = routing_cfg.get("homeRequireStreet") or None
    home_nid, hqx, hqy = snap_point_to_graph(
        home["x"],
        home["y"],
        home.get("gmapsAddress", ""),
        base_coords,
        base_adj,
        base_segments,
        require_street=req_street,
    )
    print(f"[HOME] Centered at ({home['x']}, {home['y']}) -> snapped to road at ({hqx}, {hqy}) [mode={route_mode}]")

    for p in d["pois"]:
        coords = list(base_coords)
        adj = defaultdict(list, {k: list(v) for k, v in base_adj.items()})
        poi_nid, pqx, pqy = snap_point_to_graph(
            p["x"], p["y"], p.get("gmapsAddress", ""), coords, adj, base_segments
        )
        res = dijkstra_route(home_nid, poi_nid, coords, adj)
        if res:
            pts, total_px, street_labels = res
            if math.hypot(pts[0][0] - home["x"], pts[0][1] - home["y"]) > 1.0:
                pts.insert(0, [home["x"], home["y"]])
            if math.hypot(pts[-1][0] - p["x"], pts[-1][1] - p["y"]) > 1.5:
                pts.append([p["x"], p["y"]])

            full_px = sum(math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) for i in range(1, len(pts)))
            dist_m = round(full_px / px_per_m)
            walk_min = max(1, round(dist_m / 75.0))
            drive_min = max(2, round(dist_m / 360.0))

            p["distanceMeters"] = dist_m
            p["distanceKm"] = round(dist_m / 1000.0, 2)
            p["walkMinutes"] = walk_min
            p["driveMinutes"] = drive_min
            p["routePoints"] = pts
            p["streetLabels"] = street_labels
            eta = drive_min if route_mode == "drive" else walk_min
            print(
                f"{p['displayName']:38} | {dist_m:5} m ({p['distanceKm']:.2f} km, ~{eta:2} mnt) | streets={[s['name'] for s in street_labels]}"
            )

    # Anti-overlap layout for 34 POIs
    resolve_icon_collisions(d["pois"], (home["x"], home["y"]))

    cx, cy = d["meta"]["center"]
    max_x_off = max(abs(p["displayX"] - cx) for p in d["pois"])
    max_y_off = max(abs(p["displayY"] - cy) for p in d["pois"])
    d["meta"]["overviewHalfSpan"] = [round(max_x_off + 115.0, 1), round(max_y_off + 125.0, 1)]

    JSON_PATH.write_text(json.dumps(d, indent=2, ensure_ascii=False), encoding="utf-8")
    json_min = json.dumps(d, ensure_ascii=False, separators=(",", ":"))
    JS_PATH.write_text(f"window.TETANGGA_MAP_DATA = {json_min};\n", encoding="utf-8")
    print(f"\nUpdated data/map-data.json and data/map-data.js ({JS_PATH.stat().st_size // 1024} KB) successfully!")


if __name__ == "__main__":
    main()
