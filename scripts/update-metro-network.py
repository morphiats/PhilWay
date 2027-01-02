"""Refresh Metro route paths and stops from SEPTA's documented public Metro APIs."""
import concurrent.futures
import datetime
import json
import pathlib
import urllib.request
import xml.etree.ElementTree as ET

ROUTES = [
    ('L1', 'Market–Frankford', 'metro', '#4faaff'),
    ('B1', 'Broad Street Local', 'metro', '#ff9448'),
    ('B2', 'Broad Street Express', 'metro', '#fbb45d'),
    ('B3', 'Broad–Ridge Spur', 'metro', '#e77e3d'),
    ('M1', 'Norristown High Speed', 'metro', '#bf9dff'),
    ('T1', 'Route 10 · Malvern', 'trolley', '#4ed99a'),
    ('T2', 'Route 34 · Angora', 'trolley', '#69e1ae'),
    ('T3', 'Route 13 · Yeadon', 'trolley', '#2bbd92'),
    ('T4', 'Route 11 · Darby', 'trolley', '#5bc8be'),
    ('T5', 'Route 36 · Eastwick', 'trolley', '#a4e573'),
    ('G1', 'Girard', 'trolley', '#f275b5'),
    ('D1', 'Media', 'trolley', '#44c6ca'),
    ('D2', 'Sharon Hill', 'trolley', '#7de0e3'),
]
BASE = 'https://www3.septa.org/api/v2/'
NS = {'k': 'http://www.opengis.net/kml/2.2'}

def read(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'PhilWay network import/2.0'})
    with urllib.request.urlopen(req, timeout=25) as res:
        return res.read()

def load_route(spec):
    rid, name, group, color = spec
    root = ET.fromstring(read(BASE + 'kml/?route=' + rid + '&type=route'))
    raw_stops = json.loads(read(BASE + 'stops/?route_id=' + rid))
    releases = sorted({str(s.get('release_name', '')) for s in raw_stops})
    release = max((r for r in releases if r <= datetime.date.today().strftime('%Y%m%d')), default=releases[-1])
    stops, seen = [], set()
    for s in raw_stops:
        if str(s.get('release_name', '')) != release:
            continue
        try:
            coords = [round(float(s['stop_lon']), 6), round(float(s['stop_lat']), 6)]
            seq = int(s['stop_sequence'])
            direction = int(s['direction_id'])
            stop_id = str(s['stop_id'])
            child = str(s.get('child_stop_id') or '')
            key = (direction, seq, stop_id, child)
            if key in seen or not (-76 < coords[0] < -74 and 39 < coords[1] < 41):
                continue
            seen.add(key)
            stops.append({'id':stop_id,'child':child,'name':s.get('stop_name') or s.get('child_stop_name') or stop_id,
                          'coords':coords,'direction':direction,'seq':seq})
        except (ValueError, TypeError, KeyError):
            continue
    patterns = {}
    for p in root.findall('.//k:Placemark', NS):
        data = {d.attrib.get('name'): (d.find('k:value', NS).text or '') for d in p.findall('.//k:Data', NS) if d.find('k:value', NS) is not None}
        try: direction = int(data.get('direction_id','-1'))
        except ValueError: direction = -1
        trip_ids = data.get('trip_ids','').split(',')
        for item in p.findall('.//k:LineString/k:coordinates', NS):
            coords = [[round(float(v.split(',')[0]),6), round(float(v.split(',')[1]),6)] for v in item.text.strip().split()]
            if len(coords)<2: continue
            key = (direction, tuple(tuple(c) for c in coords))
            if key not in patterns:
                patterns[key] = {'direction':direction,'coords':coords,'trips':[]}
            patterns[key]['trips'].extend(t for t in trip_ids if t)
    paths = []
    for pat in patterns.values():
        pat['trips'] = sorted(set(pat['trips']))
        paths.append(pat)
    if not paths or not stops:
        raise ValueError(f'No usable geometry or stops for {rid}')
    print(rid, len(paths), len(stops), release, flush=True)
    return {'id':rid,'name':name,'group':group,'color':color,'release':release,'paths':paths,'stops':stops}

def regional_stations():
    # Public endpoint supplies up to 50 nearest locations per request; cover the
    # region from several fixed reference points, never the visitor's location.
    centers = [(39.9526,-75.1636),(40.09,-75.42),(40.2,-75.28),(40.12,-74.94),(39.86,-75.37),(40.01,-75.58),(40.3,-75.02)]
    stations = {}
    for lat, lon in centers:
        url = f'https://www3.septa.org/api/locations/get_locations.php?lon={lon}&lat={lat}&type=rail_stations&radius=80'
        for s in json.loads(read(url)):
            try:
                coords = [round(float(s['location_lon']),6), round(float(s['location_lat']),6)]
                sid = str(s['location_id'])
                if -76.1 < coords[0] < -74 and 39 < coords[1] < 41:
                    stations[sid] = {'id':sid, 'name':s['location_name'], 'coords':coords}
            except (KeyError, TypeError, ValueError):
                continue
    return sorted(stations.values(), key=lambda s: s['name'].lower())

def main():
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        routes=list(pool.map(load_route, ROUTES))
    output = {'source':'SEPTA Metro route KML and route stops API (public)', 'generatedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(), 'routes':routes, 'railStations':regional_stations()}
    pathlib.Path('src/data/metroNetwork.json').write_text(json.dumps(output, separators=(',',':'), ensure_ascii=False)+'\n')
    print('Saved',len(routes),'routes')

if __name__=='__main__':
    main()
