"""
sync_poi.py — Pipeline otomatis Sekitar TeTangGa Bandung.

Cara pakai di masa depan (saat menambah/mengubah baris di daftar_POI.xlsx):
    python scripts/sync_poi.py

Yang dilakukan skrip ini secara otomatis:
1. Membaca seluruh data dari daftar_POI.xlsx (Home + semua POI).
2. Membuka link maps.app.goo.gl untuk menarik koordinat asli, nama resmi Google Maps,
   alamat, dan foto preview tempat (disimpan ke assets/thumbs/).
3. Mengambil jaringan jalan asli dari OpenStreetMap (Overpass API) berpusat tepat
   di TeTangGa Bandung.
4. Menghitung rute jalan kaki nyata, jarak (km), dan urutan nama jalan yang dilewati
   dari TeTangGa Bandung ke tiap POI (OSRM routed-foot).
5. Memproyeksikan semua jalan & rute ke sistem koordinat SVG berpusat di TeTangGa Bandung
   dan menyimpan ke data/map-data.json serta data/map-data.js.
"""

import html
import json
import math
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
EXCEL_PATH = ROOT / "daftar_POI.xlsx"
DATA_DIR = ROOT / "data"
THUMB_DIR = ROOT / "assets" / "thumbs"
DATA_DIR.mkdir(parents=True, exist_ok=True)
THUMB_DIR.mkdir(parents=True, exist_ok=True)

BOT_HEADERS = {
    "User-Agent": "WhatsApp/2.23.20.0",
    "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
}
BROWSER_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
}

SVG_SIZE = 1600.0
SVG_CENTER = SVG_SIZE / 2.0


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "poi"


def haversine_m(lat1, lng1, lat2, lng2):
    R = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def http_get(url: str, headers: dict, timeout: int = 30):
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.geturl(), resp.read()


def extract_meta(html_text: str, prop: str):
    patterns = [
        rf'<meta[^>]+(?:property|itemprop|name)=["\']{re.escape(prop)}["\'][^>]+content=["\']([^"\']+)["\']',
        rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|itemprop|name)=["\']{re.escape(prop)}["\']',
    ]
    for pat in patterns:
        m = re.search(pat, html_text, re.IGNORECASE)
        if m:
            val = html.unescape(m.group(1)).strip()
            if val:
                return val
    return None


def extract_coords_from_cid(maps_url: str):
    m_cid = re.search(r"[?&]cid=(\d+)", maps_url)
    if not m_cid:
        return None, None
    cid = m_cid.group(1)
    embed_url = f"https://maps.google.com/maps?cid={cid}&output=embed"
    try:
        _, raw = http_get(embed_url, BROWSER_HEADERS, timeout=20)
        text = raw.decode("utf-8", errors="ignore")
        m = re.search(rf"\[(-?\d+\.\d+),(-?\d+\.\d+)\],\"{re.escape(cid)}\"", text)
        if m:
            return float(m.group(1)), float(m.group(2))
        m2 = re.search(r"\"[^\"]+\",\[(-?\d+\.\d+),(-?\d+\.\d+)\],\"\d+\"", text)
        if m2:
            return float(m2.group(1)), float(m2.group(2))
    except Exception as e:
        print(f"   [warn] gagal ekstrak koordinat CID {cid}: {e}")
    return None, None


def extract_coords(final_url: str, html_text: str):
    for src in (final_url, html_text):
        m = re.search(r"!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)", src)
        if m:
            return float(m.group(1)), float(m.group(2))
    m = re.search(r"@(-?\d+\.\d+),(-?\d+\.\d+)", final_url)
    if m:
        return float(m.group(1)), float(m.group(2))
    m = re.search(r"center=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)", html_text)
    if m:
        return float(m.group(1)), float(m.group(2))
    return None, None


def extract_place_name_from_url(resolved_url: str):
    m = re.search(r"/maps/place/([^/@]+)", resolved_url)
    if m:
        return urllib.parse.unquote_plus(m.group(1)).strip()
    return None


def icon_path_for_category(category: str) -> str:
    key = category.strip().lower().replace(" ", "_")
    candidate = ROOT / "assets" / "icons" / f"{key}.png"
    if candidate.exists():
        return f"assets/icons/{key}.png"
    root_candidate = ROOT / f"{key}.png"
    if root_candidate.exists():
        return f"{key}.png"
    return "assets/icons/kopi.png"


def fetch_pois_from_excel():
    wb = openpyxl.load_workbook(EXCEL_PATH)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    existing_by_url = {}
    map_data_file = DATA_DIR / "map-data.json"
    if map_data_file.exists():
        try:
            prev = json.loads(map_data_file.read_text(encoding="utf-8"))
            if prev.get("home") and prev["home"].get("mapsUrl"):
                existing_by_url[prev["home"]["mapsUrl"]] = prev["home"]
            for it in prev.get("pois", []):
                if it.get("mapsUrl"):
                    existing_by_url[it["mapsUrl"]] = it
        except Exception:
            pass

    items = []
    for row in rows[1:]:
        if not row or not row[0]:
            continue
        display_name = str(row[0]).strip()
        description = str(row[1]).strip() if len(row) > 1 and row[1] else ""
        category = str(row[2]).strip() if len(row) > 2 and row[2] else ""
        maps_url = str(row[3]).strip() if len(row) > 3 and row[3] else ""
        manual_dist = row[4] if len(row) > 4 else None
        pid = slugify(display_name)
        is_home = category.lower() == "home"
        print(f"[POI] {display_name} ({category})")

        cached = existing_by_url.get(maps_url)
        if cached and cached.get("lat") is not None and (is_home or (cached.get("thumbnail") and (ROOT / cached["thumbnail"]).exists())):
            print(f"   [cache] coords=({cached['lat']}, {cached['lng']}) | title={cached.get('gmapsTitle')!r}")
            items.append(
                {
                    "id": pid,
                    "displayName": display_name,
                    "description": description,
                    "category": category,
                    "isHome": is_home,
                    "icon": icon_path_for_category(category),
                    "mapsUrl": maps_url,
                    "resolvedUrl": cached.get("resolvedUrl", maps_url),
                    "lat": cached["lat"],
                    "lng": cached["lng"],
                    "gmapsTitle": cached.get("gmapsTitle", display_name),
                    "gmapsAddress": cached.get("gmapsAddress", ""),
                    "gmapsSubtitle": cached.get("gmapsSubtitle", ""),
                    "thumbnail": cached.get("thumbnail", ""),
                    "manualDistance": manual_dist,
                }
            )
            continue

        # Fetch with social crawler UA to get exact Google Maps preview card metadata
        final_url, body_bytes = http_get(maps_url, BOT_HEADERS, timeout=25)
        body = body_bytes.decode("utf-8", errors="ignore")

        # For ?cid= links, Google's HTML shell returns IP-geo fallback in center=, so resolve exact pin via embed endpoint!
        lat, lng = extract_coords_from_cid(maps_url)
        if lat is None or lng is None:
            lat, lng = extract_coords(final_url, body)

        # Fallback to browser UA if bot UA didn't expose !3d/!4d
        if lat is None or lng is None:
            b_url, b_bytes = http_get(maps_url, BROWSER_HEADERS, timeout=25)
            b_body = b_bytes.decode("utf-8", errors="ignore")
            lat, lng = extract_coords(b_url, b_body)
            final_url = b_url

        og_title = extract_meta(body, "og:title") or extract_meta(body, "name") or ""
        og_desc = extract_meta(body, "og:description") or extract_meta(body, "description") or ""
        og_image = extract_meta(body, "og:image") or extract_meta(body, "image") or ""

        gmaps_title = display_name
        gmaps_address = ""
        if og_title and og_title.lower() != "google maps":
            if "·" in og_title:
                parts = [p.strip() for p in og_title.split("·", 1)]
                gmaps_title = parts[0]
                gmaps_address = parts[1]
            else:
                gmaps_title = og_title
        else:
            url_name = extract_place_name_from_url(final_url)
            if url_name:
                gmaps_title = url_name

        # Check if og_image is a real place photo (lh3/lh5.googleusercontent.com or streetview) vs staticmap
        thumb_rel = ""
        if not is_home and og_image:
            is_staticmap = "staticmap" in og_image.lower()
            img_to_dl = og_image
            if not is_staticmap:
                img_to_dl = re.sub(r"=w\d+-h\d+[^&\"']*", "=w480-h360-k-no", og_image)
            thumb_file = THUMB_DIR / f"{pid}.jpg"
            try:
                _, img_data = http_get(img_to_dl, BROWSER_HEADERS, timeout=25)
                if len(img_data) > 2000:
                    thumb_file.write_bytes(img_data)
                    thumb_rel = f"assets/thumbs/{pid}.jpg"
            except Exception as e:
                print(f"   [warn] gagal unduh foto {pid}: {e}")
                if thumb_file.exists():
                    thumb_rel = f"assets/thumbs/{pid}.jpg"

        print(
            f"   coords=({lat}, {lng}) | title={gmaps_title!r} | addr={gmaps_address[:55]!r} | photo={'YES' if thumb_rel and 'staticmap' not in og_image.lower() else 'MAP/NONE'}"
        )

        items.append(
            {
                "id": pid,
                "displayName": display_name,
                "description": description,
                "category": category,
                "isHome": is_home,
                "icon": icon_path_for_category(category),
                "mapsUrl": maps_url,
                "resolvedUrl": final_url,
                "lat": lat,
                "lng": lng,
                "gmapsTitle": gmaps_title,
                "gmapsAddress": gmaps_address,
                "gmapsSubtitle": og_desc,
                "thumbnail": thumb_rel,
                "manualDistance": manual_dist,
            }
        )
        time.sleep(0.25)

    return items


def fetch_osm_roads(south: float, west: float, north: float, east: float):
    query = f"""
[out:json][timeout:35];
(
  way["highway"~"^(trunk|trunk_link|primary|secondary|tertiary|residential|unclassified|living_street|service|pedestrian|footway|path|primary_link|secondary_link|tertiary_link)$"]({south:.6f},{west:.6f},{north:.6f},{east:.6f});
);
out body;
>;
out skel qt;
"""
    endpoints = [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
        "https://lz4.overpass-api.de/api/interpreter",
    ]
    data_bytes = urllib.parse.urlencode({"data": query}).encode("utf-8")
    last_err = None
    for ep in endpoints:
        try:
            print(f"[OSM] Fetching road network from {ep} ...")
            req = urllib.request.Request(
                ep,
                data=data_bytes,
                headers={
                    "User-Agent": "SekitarTetanggaBandung/1.0",
                    "Content-Type": "application/x-www-form-urlencoded",
                },
            )
            with urllib.request.urlopen(req, timeout=45) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as e:
            print(f"   [warn] Overpass failed on {ep}: {e}")
            last_err = e
    raise RuntimeError(f"All Overpass endpoints failed: {last_err}")


def fetch_osrm_walking_route(home_lat, home_lng, poi_lat, poi_lng):
    endpoints = [
        f"https://routing.openstreetmap.de/routed-foot/route/v1/foot/{home_lng:.6f},{home_lat:.6f};{poi_lng:.6f},{poi_lat:.6f}?overview=full&geometries=geojson&steps=true",
        f"https://router.project-osrm.org/route/v1/foot/{home_lng:.6f},{home_lat:.6f};{poi_lng:.6f},{poi_lat:.6f}?overview=full&geometries=geojson&steps=true",
    ]
    for ep in endpoints:
        try:
            _, raw = http_get(ep, {"User-Agent": "SekitarTetanggaBandung/1.0"}, timeout=25)
            obj = json.loads(raw.decode("utf-8"))
            if obj.get("code") == "Ok" and obj.get("routes"):
                return obj["routes"][0]
        except Exception as e:
            print(f"   [warn] OSRM failed on {ep[:45]}: {e}")
    return None


def reverse_geocode_address(lat, lng):
    try:
        url = f"https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat={lat:.6f}&lon={lng:.6f}&accept-language=id"
        _, raw = http_get(url, {"User-Agent": "SekitarTetanggaBandung/1.0"}, timeout=15)
        obj = json.loads(raw.decode("utf-8"))
        addr = obj.get("address", {})
        parts = []
        road = addr.get("road") or addr.get("pedestrian") or addr.get("footway")
        if road:
            parts.append(road)
        suburb = addr.get("village") or addr.get("suburb") or addr.get("neighbourhood")
        if suburb:
            parts.append(suburb)
        city_dist = addr.get("city_district")
        if city_dist and city_dist not in parts:
            parts.append(city_dist)
        city = addr.get("city") or "Kota Bandung"
        parts.append(city)
        return ", ".join(parts)
    except Exception:
        return "Dago, Kota Bandung"


def make_projector(center_lat: float, center_lng: float, half_span_m: float):
    cos_lat = math.cos(math.radians(center_lat))
    m_per_deg_lat = 111132.0
    m_per_deg_lng = 111320.0 * cos_lat
    scale = (SVG_SIZE / 2.0) / half_span_m

    def project(lat: float, lng: float):
        dx_m = (lng - center_lng) * m_per_deg_lng
        dy_m = (center_lat - lat) * m_per_deg_lat  # north is up (-y)
        x = SVG_CENTER + dx_m * scale
        y = SVG_CENTER + dy_m * scale
        return round(x, 2), round(y, 2)

    return project, scale


def polyline_length(pts):
    total = 0.0
    for i in range(1, len(pts)):
        total += math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    return total


def clean_street_name(name: str) -> str:
    if not name:
        return ""
    name = name.strip()
    # Normalize "Jalan " -> "Jl. " for crisp compact map labels
    name = re.sub(r"^Jalan\s+", "Jl. ", name, flags=re.IGNORECASE)
    return name


def build_street_labels_for_route(route_obj, project, full_pts):
    """Extract ordered unique street names with their progress along the route and SVG anchor."""
    total_len = polyline_length(full_pts) or 1.0
    steps = []
    for leg in route_obj.get("legs", []):
        steps.extend(leg.get("steps", []))

    seen = set()
    labels = []
    cum_dist = 0.0
    route_dist = route_obj.get("distance", 1.0) or 1.0

    for st in steps:
        st_dist = st.get("distance", 0.0)
        raw_name = clean_street_name(st.get("name", ""))
        coords = st.get("geometry", {}).get("coordinates", [])
        if raw_name and raw_name.lower() not in seen and len(coords) >= 2:
            seen.add(raw_name.lower())
            # Place label near the middle of this step
            mid_idx = len(coords) // 2
            lng_m, lat_m = coords[mid_idx]
            mx, my = project(lat_m, lng_m)
            # Trigger progress when walker enters ~25% into this street
            trigger_progress = min(0.95, max(0.04, (cum_dist + st_dist * 0.22) / route_dist))
            # Calculate gentle angle of the segment
            p_start = project(coords[0][1], coords[0][0])
            p_end = project(coords[-1][1], coords[-1][0])
            dx = p_end[0] - p_start[0]
            dy = p_end[1] - p_start[1]
            # Offset slightly perpendicular so label doesn't sit directly on top of yellow line
            seg_len = math.hypot(dx, dy) or 1.0
            nx, ny = -dy / seg_len, dx / seg_len
            ox = round(mx + nx * 16, 1)
            oy = round(my + ny * 16, 1)
            labels.append(
                {
                    "name": raw_name,
                    "x": ox,
                    "y": oy,
                    "anchorX": round(mx, 1),
                    "anchorY": round(my, 1),
                    "trigger": round(trigger_progress, 3),
                }
            )
        cum_dist += st_dist

    return labels


def resolve_icon_collisions(pois, home_xy, min_dist=74.0):
    """
    Compute gentle display offsets (displayX, displayY) only if two POI icons would
    visually overlap at overview scale, while preserving exact real (x, y) for routes!
    """
    nodes = [{"id": "home", "x": home_xy[0], "y": home_xy[1], "fixed": True}]
    for p in pois:
        nodes.append({"id": p["id"], "x": p["x"], "y": p["y"], "ox": p["x"], "oy": p["y"], "fixed": False})

    for _ in range(45):
        moved = False
        for i in range(len(nodes)):
            for j in range(i + 1, len(nodes)):
                a, b = nodes[i], nodes[j]
                dx = b["x"] - a["x"]
                dy = b["y"] - a["y"]
                d = math.hypot(dx, dy)
                req = 86.0 if (a["fixed"] or b["fixed"]) else min_dist
                if d < req:
                    if d < 0.01:
                        dx, dy, d = 1.0, 0.5, 1.118
                    push = (req - d) * 0.52
                    ux, uy = dx / d, dy / d
                    if a["fixed"]:
                        b["x"] += ux * push * 1.4
                        b["y"] += uy * push * 1.4
                    elif b["fixed"]:
                        a["x"] -= ux * push * 1.4
                        a["y"] -= uy * push * 1.4
                    else:
                        a["x"] -= ux * push
                        a["y"] -= uy * push
                        b["x"] += ux * push
                        b["y"] += uy * push
                    moved = True
        # Gentle spring back toward exact real position
        for n in nodes:
            if not n["fixed"]:
                n["x"] += (n["ox"] - n["x"]) * 0.08
                n["y"] += (n["oy"] - n["y"]) * 0.08
        if not moved:
            break

    pos_map = {n["id"]: (round(n["x"], 1), round(n["y"], 1)) for n in nodes}
    for p in pois:
        dx, dy = pos_map[p["id"]]
        p["displayX"] = dx
        p["displayY"] = dy


def main():
    cfg_path = ROOT / "config.json"
    cfg = json.loads(cfg_path.read_text(encoding="utf-8")) if cfg_path.exists() else {}
    prop_name = cfg.get("propertyName", "Villaito Dago")

    items = fetch_pois_from_excel()
    home = next((x for x in items if x["isHome"]), None)
    if not home or home["lat"] is None:
        raise RuntimeError(f"Baris Home ({prop_name}) tidak ditemukan atau gagal ambil koordinat.")
    pois = [x for x in items if not x["isHome"]]

    # Determine symmetric bounding span centered EXACTLY on TeTangGa Bandung
    max_dx_m = 0.0
    max_dy_m = 0.0
    cos_lat = math.cos(math.radians(home["lat"]))
    for p in pois:
        dx_m = abs(p["lng"] - home["lng"]) * 111320.0 * cos_lat
        dy_m = abs(p["lat"] - home["lat"]) * 111132.0
        max_dx_m = max(max_dx_m, dx_m)
        max_dy_m = max(max_dy_m, dy_m)

    # Half-span of the full SVG canvas (with generous margin so edge roads fill wide/tall screens)
    poi_max_r = max(max_dx_m, max_dy_m)
    half_span_m = max(1150.0, poi_max_r * 1.65)
    project, px_per_m = make_projector(home["lat"], home["lng"], half_span_m)
    print(f"\n[MAP] Centered on Home ({home['lat']}, {home['lng']}) | poi_max_r={poi_max_r:.0f}m | half_span={half_span_m:.0f}m | scale={px_per_m:.3f} px/m")

    # Fetch OSM road skeleton for the full SVG canvas
    dlat = half_span_m / 111132.0
    dlng = half_span_m / (111320.0 * cos_lat)
    osm = fetch_osm_roads(
        home["lat"] - dlat,
        home["lng"] - dlng,
        home["lat"] + dlat,
        home["lng"] + dlng,
    )

    node_coords = {}
    for el in osm.get("elements", []):
        if el.get("type") == "node":
            node_coords[el["id"]] = (el["lat"], el["lon"])

    tier_map = {
        "trunk": "major",
        "trunk_link": "major",
        "primary": "major",
        "primary_link": "major",
        "secondary": "major",
        "secondary_link": "major",
        "tertiary": "medium",
        "tertiary_link": "medium",
        "unclassified": "minor",
        "residential": "minor",
        "living_street": "minor",
        "pedestrian": "path",
        "service": "alley",
        "footway": "path",
        "path": "path",
    }

    roads = []
    for el in osm.get("elements", []):
        if el.get("type") != "way":
            continue
        tags = el.get("tags", {})
        hw = tags.get("highway", "")
        if hw not in tier_map:
            continue
        # Skip private driveways or parking aisles to keep road skeleton crisp & editorial
        if hw == "service" and tags.get("service") in ("parking_aisle", "driveway", "private"):
            continue
        if tags.get("access") == "private":
            continue
        pts = []
        for nid in el.get("nodes", []):
            if nid in node_coords:
                pts.append(project(*node_coords[nid]))
        if len(pts) >= 2:
            roads.append(
                {
                    "tier": tier_map[hw],
                    "name": clean_street_name(tags.get("name", "")),
                    "pts": pts,
                }
            )

    print(f"[OSM] Extracted {len(roads)} clean road segments.")

    # Project Home & POIs (exact walking routes, distances & street names are computed locally
    # on our exact rendered OSM road graph by reroute_local.py right below!)
    home_xy = project(home["lat"], home["lng"])
    home["x"], home["y"] = home_xy

    for p in pois:
        px, py = project(p["lat"], p["lng"])
        p["x"], p["y"] = px, py
        if not p["gmapsAddress"]:
            p["gmapsAddress"] = reverse_geocode_address(p["lat"], p["lng"])
            time.sleep(0.6)
        dist_m = round(haversine_m(home["lat"], home["lng"], p["lat"], p["lng"]) * 1.25)
        p["distanceMeters"] = dist_m
        p["distanceKm"] = round(dist_m / 1000.0, 2)
        p["walkMinutes"] = max(1, round(dist_m / 75.0))
        p["routePoints"] = [list(home_xy), [px, py]]
        p["streetLabels"] = []

    # Compute gentle anti-overlap display positions for overview
    resolve_icon_collisions(pois, home_xy, min_dist=68.0)

    # Compute ideal initial overview viewBox centered EXACTLY on Home (800, 800)
    # so all 10 POIs sit comfortably inside the visible frame with breathing room!
    max_x_off = max(abs(p["displayX"] - SVG_CENTER) for p in pois)
    max_y_off = max(abs(p["displayY"] - SVG_CENTER) for p in pois)
    overview_half_x = round(max_x_off + 125.0, 1)
    overview_half_y = round(max_y_off + 145.0, 1)

    output = {
        "config": cfg,
        "meta": {
            "title": f"Sekitar {prop_name}",
            "igHandle": cfg.get("igHandle", "@villaito.dago"),
            "topBarText": cfg.get("topBarText", f"Di sekitar {prop_name} ada apa aja ya?"),
            "brandBlue": cfg.get("colors", {}).get("primary", "#10332D"),
            "brandYellow": cfg.get("colors", {}).get("accent", "#BC832C"),
            "svgSize": SVG_SIZE,
            "center": [SVG_CENTER, SVG_CENTER],
            "overviewHalfSpan": [overview_half_x, overview_half_y],
            "pxPerMeter": round(px_per_m, 4),
            "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
        },
        "home": home,
        "pois": pois,
        "roads": roads,
    }

    json_path = DATA_DIR / "map-data.json"
    js_path = DATA_DIR / "map-data.js"
    json_str = json.dumps(output, ensure_ascii=False, separators=(",", ":"))
    json_path.write_text(json.dumps(output, indent=2, ensure_ascii=False), encoding="utf-8")
    js_path.write_text(f"window.TETANGGA_MAP_DATA = {json_str};\n", encoding="utf-8")
    print(f"\n[DONE] Generated {json_path} ({json_path.stat().st_size // 1024} KB) and {js_path} ({js_path.stat().st_size // 1024} KB)")

    # Refine routes directly on the exact rendered OSM road graph for sub-pixel alignment
    try:
        import reroute_local
        print("\n[REFINE] Aligning walking routes to rendered OSM SVG roads...")
        reroute_local.main()
    except Exception as e:
        print(f"[warn] Local reroute refinement skipped: {e}")


if __name__ == "__main__":
    main()
