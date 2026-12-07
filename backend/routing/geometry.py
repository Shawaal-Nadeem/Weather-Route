"""Polyline sampling using provider segment timing, with exact endpoint coverage."""
import math
METER_PER_MILE = 1609.344

def haversine(a, b):
    lon1, lat1, lon2, lat2 = map(math.radians, [*a, *b])
    d = math.sin((lat2-lat1)/2)**2 + math.cos(lat1)*math.cos(lat2)*math.sin((lon2-lon1)/2)**2
    return 6371008.8 * 2 * math.asin(min(1, math.sqrt(d)))

def sample_route(route, spacing):
    coords = route['geometry']['coordinates']
    annotations = route.get('legs', [])
    distances = [v for leg in annotations for v in leg.get('annotation', {}).get('distance', [])]
    durations = [v for leg in annotations for v in leg.get('annotation', {}).get('duration', [])]
    if len(distances) != len(coords)-1 or len(durations) != len(coords)-1:
        distances = [haversine(a,b) for a,b in zip(coords, coords[1:])]
        total = sum(distances)
        durations = [d / total * route['duration'] for d in distances] if total else [0] * len(distances)
    total = sum(distances)
    if total <= 0:
        raise ValueError('Origin and destination must be different.')
    # Normalize provider segment distance/time sums to route totals.
    distances = [d * route['distance']/total for d in distances]
    time_total = sum(durations)
    durations = [d * route['duration']/time_total for d in durations] if time_total else [0] * len(durations)
    total = route['distance']
    step = spacing * METER_PER_MILE
    targets = [i * step for i in range(math.ceil(total/step))] + [total]
    result, segment, before, elapsed = [], 0, 0.0, 0.0
    for target in targets:
        while segment < len(distances)-1 and before + distances[segment] < target:
            before += distances[segment]
            elapsed += durations[segment]
            segment += 1
        fraction = min(1, max(0, (target-before)/distances[segment])) if distances[segment] else 0
        a,b = coords[segment], coords[segment+1]
        result.append({'longitude': a[0]+(b[0]-a[0])*fraction, 'latitude': a[1]+(b[1]-a[1])*fraction,
                       'mile': target/METER_PER_MILE, 'elapsed_seconds': elapsed+durations[segment]*fraction})
    return result

def corridor_points(routes):
    """Three samples across each of 13 stations; ~20 mile corridor each side."""
    points = {}
    for route in routes:
        coords = route['geometry']['coordinates']
        for i in range(13):
            lon,lat = coords[round(i*(len(coords)-1)/12)]
            for delta in (-.25, 0, .25):
                key = (round(lat+delta, 3), round(lon, 3))
                points[key] = {'latitude': key[0], 'longitude': key[1]}
    return list(points.values())
