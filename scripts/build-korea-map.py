import json, math

def main(src, out_js):
    d = json.load(open(src))
    feats = [f for f in d['features'] if (f['properties'].get('iso_a2') == 'KR' or f['properties'].get('adm0_a3') == 'KOR')]

    NAME_KO = {
        'Gangwon': '강원특별자치도', 'Gyeonggi': '경기도', 'South Chungcheong': '충청남도',
        'Incheon': '인천광역시', 'North Jeolla': '전북특별자치도', 'South Jeolla': '전라남도',
        'South Gyeongsang': '경상남도', 'Busan': '부산광역시', 'Ulsan': '울산광역시',
        'North Gyeongsang': '경상북도', 'Jeju': '제주특별자치도', 'Seoul': '서울특별시',
        'Daejeon': '대전광역시', 'Sejong': '세종특별자치시', 'North Chungcheong': '충청북도',
        'Gwangju': '광주광역시', 'Daegu': '대구광역시',
    }
    SHORT_KO = {
        'Gangwon': '강원', 'Gyeonggi': '경기', 'South Chungcheong': '충남', 'Incheon': '인천',
        'North Jeolla': '전북', 'South Jeolla': '전남', 'South Gyeongsang': '경남', 'Busan': '부산',
        'Ulsan': '울산', 'North Gyeongsang': '경북', 'Jeju': '제주', 'Seoul': '서울',
        'Daejeon': '대전', 'Sejong': '세종', 'North Chungcheong': '충북', 'Gwangju': '광주', 'Daegu': '대구',
    }
    SLUG = {
        'Gangwon': 'gangwon', 'Gyeonggi': 'gyeonggi', 'South Chungcheong': 'chungnam',
        'Incheon': 'incheon', 'North Jeolla': 'jeonbuk', 'South Jeolla': 'jeonnam',
        'South Gyeongsang': 'gyeongnam', 'Busan': 'busan', 'Ulsan': 'ulsan',
        'North Gyeongsang': 'gyeongbuk', 'Jeju': 'jeju', 'Seoul': 'seoul',
        'Daejeon': 'daejeon', 'Sejong': 'sejong', 'North Chungcheong': 'chungbuk',
        'Gwangju': 'gwangju', 'Daegu': 'daegu',
    }

    # Label anchors (viewBox coordinates) — centroid of the main polygon, adjusted by hand
    # where labels of neighbouring small cities would collide (checked in tests/ui_verify.py).
    LABEL_OVERRIDE = {
        'gangwon': [347, 205],
        'gyeonggi': [236, 168],
        'chungnam': [100, 392],
        'incheon': [76, 192],
        'jeonbuk': [168, 566],
        'jeonnam': [132, 728],
        'gyeongnam': [360, 650],
        'busan': [471, 662],
        'ulsan': [505, 600],
        'gyeongbuk': [420, 438],
        'jeju': [92, 990],
        'seoul': [158, 215],
        'daejeon': [215, 436],
        'sejong': [190, 402],
        'chungbuk': [292, 378],
        'gwangju': [146, 654],
        'daegu': [404, 526],
    }

    def ring_area(ring):
        s = 0
        for i in range(len(ring) - 1):
            s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
        return abs(s) / 2

    def douglas_peucker(pts, tol):
        if len(pts) <= 2:
            return pts
        x1, y1 = pts[0]; x2, y2 = pts[-1]
        dx, dy = x2 - x1, y2 - y1
        den = math.hypot(dx, dy)
        best = -1.0; idx = -1
        for i in range(1, len(pts) - 1):
            px, py = pts[i]
            dist = abs(dy * px - dx * py + x2 * y1 - y2 * x1) / den if den else math.hypot(px - x1, py - y1)
            if dist > best:
                best = dist; idx = i
        if best > tol:
            return douglas_peucker(pts[:idx + 1], tol)[:-1] + douglas_peucker(pts[idx:], tol)
        return [pts[0], pts[-1]]

    LAT0 = 36.0
    COS = math.cos(math.radians(LAT0))
    LON_MIN, LON_MAX = 125.95, 129.65
    LAT_MIN, LAT_MAX = 33.10, 38.70
    W = 560.0
    scale = W / ((LON_MAX - LON_MIN) * COS)
    H = (LAT_MAX - LAT_MIN) * scale
    TOL = 0.006  # degrees (~0.6 km)

    def proj(lon, lat):
        return round((lon - LON_MIN) * COS * scale, 1), round((LAT_MAX - lat) * scale, 1)

    def poly_outer_rings(geom):
        polys = [geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates']
        kept = []
        for poly in polys:
            outer = poly[0]
            a = ring_area(outer)
            cx = sum(p[0] for p in outer) / len(outer)
            if a < 0.01:          # tiny islets
                continue
            if cx < 125.8 or cx > 130.2:  # Baengnyeongdo (west), Ulleungdo (east)
                continue
            kept.append((outer, poly[1:]))
        return kept

    provinces = []
    for f in feats:
        name = f['properties']['name']
        slug = SLUG[name]
        parts = []
        for outer, holes in poly_outer_rings(f['geometry']):
            for ring in [outer] + holes:
                pts = [(p[0], p[1]) for p in ring]
                if pts[0] == pts[-1]:
                    pts = pts[:-1]
                simp = douglas_peucker(pts + [pts[0]], TOL)[:-1]
                if len(simp) < 3:
                    continue
                coords = [proj(lon, lat) for lon, lat in simp]
                parts.append('M' + 'L'.join(f'{x:g},{y:g}' for x, y in coords) + 'Z')
        provinces.append({
            'id': slug,
            'name': NAME_KO[name],
            'shortName': SHORT_KO[name],
            'label': LABEL_OVERRIDE[slug],
            'd': ''.join(parts),
        })

    # Order: provinces with a list of fixed ids for stable diff.
    order = ['seoul','busan','daegu','incheon','gwangju','daejeon','ulsan','sejong','gyeonggi','gangwon','chungbuk','chungnam','jeonbuk','jeonnam','gyeongbuk','gyeongnam','jeju']
    provinces.sort(key=lambda p: order.index(p['id']))

    suwon = proj(127.0286, 37.2636)

    js = []
    js.append('// 대한민국 시도 경계 SVG 데이터 (17개 시도)')
    js.append('// 출처: Natural Earth 1:10m Admin 1 – States, Provinces (Public Domain)')
    js.append('//   https://www.naturalearthdata.com/ · https://github.com/nvkelso/natural-earth-vector')
    js.append('// scripts/build-korea-map.py 로 생성했습니다. 울릉도·독도·백령도 등 먼 섬은 생략하고')
    js.append('// 경계는 약 0.6km 단위로 단순화했습니다. 좌표는 등장방형 투영(위도 36° 보정)입니다.')
    js.append('')
    js.append('export const KOREA_MAP = {')
    js.append(f'  width: {round(W)},')
    js.append(f'  height: {round(H)},')
    js.append(f'  viewBox: "0 0 {round(W)} {round(H)}",')
    js.append('  attribution: "Natural Earth 1:10m Admin 1 – States, Provinces (Public Domain)",')
    js.append('  attributionUrl: "https://www.naturalearthdata.com/",')
    js.append('  note: "지도 경계: Natural Earth 1:10m 시도 경계(퍼블릭 도메인)를 단순화했습니다. 울릉도·독도·백령도 등 먼 섬은 생략했습니다.",')
    js.append('  provinces: [')
    for p in provinces:
        js.append('    {')
        js.append(f'      id: "{p["id"]}",')
        js.append(f'      name: "{p["name"]}",')
        js.append(f'      shortName: "{p["shortName"]}",')
        js.append(f'      label: [{p["label"][0]}, {p["label"][1]}],')
        js.append(f'      d: "{p["d"]}",')
        js.append('    },')
    js.append('  ],')
    js.append('  // 수원시는 경기도 안의 시군구 측정 지역이라 시도 경계 대신 점으로 표시합니다.')
    js.append(f'  regionPoints: {{ suwon: {{ x: {suwon[0]}, y: {suwon[1]}, label: [180, 266] }} }},')
    js.append('};')
    js.append('')
    open(out_js, 'w').write('\n'.join(js))
    print('wrote', out_js, len('\n'.join(js)), 'bytes,', len(provinces), 'provinces')

if __name__ == '__main__':
    import sys
    main(sys.argv[1], sys.argv[2])
