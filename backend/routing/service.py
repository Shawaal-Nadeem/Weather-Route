from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from . import providers
from .geometry import sample_route, corridor_points, METER_PER_MILE
from .risk import classify, summarize, recommend

def plan_trip(payload, now=None):
    now = now or datetime.now(timezone.utc)
    with ThreadPoolExecutor(max_workers=2) as pool:
        origin, destination = list(pool.map(providers.geocode, [payload['origin'],payload['destination']]))
    raw = providers.get_routes(origin,destination)
    if any(r['distance'] > 2500*METER_PER_MILE for r in raw):
        raise ValueError('Choose a trip under 2,500 miles to keep forecast sampling bounded.')
    departure = datetime.fromisoformat(payload['departure'].replace('Z','+00:00'))
    routes = []
    for i,route in enumerate(raw):
        routes.append({'id': f'route-{i+1}', 'name': f'Route {i+1}', 'geometry': route['geometry'],
                       'checkpoints': sample_route(route,payload['spacing']), 'raw': route})
    corridor = corridor_points(raw)
    start = now.replace(minute=0,second=0,microsecond=0)
    end = max(now+timedelta(hours=49),departure+timedelta(seconds=max(r['duration'] for r in raw))+timedelta(hours=1))
    forecasts = providers.forecast([p for r in routes for p in r['checkpoints']]+corridor,start,end)
    for route in routes:
        for i,p in enumerate(route['checkpoints']):
            arrival = departure+timedelta(seconds=p['elapsed_seconds'])
            p['id'] = f"{route['id']}-{i}"
            p['eta'] = arrival.isoformat()
            p['weather'] = providers.weather_at(forecasts[(round(p['latitude'],3),round(p['longitude'],3))],arrival)
            p['risk'] = classify(p['weather']['wind'],p['weather']['rain'],p['weather']['snow'],payload['load'])
        source = route.pop('raw')
        route['summary'] = summarize(route['checkpoints'],source['distance']/METER_PER_MILE,source['duration'])
    frames = []
    for hour in range(49):
        time = start+timedelta(hours=hour)
        frame = []
        for point in corridor:
            w = providers.weather_at(forecasts[(point['latitude'],point['longitude'])],time)
            frame.append({**point, 'score': classify(w['wind'],w['rain'],w['snow'],payload['load'])['score']})
        frames.append(frame)
    return {'mode': 'live', 'origin': origin, 'destination': destination, 'departure': departure.isoformat(),
            'load':payload['load'], 'spacing':payload['spacing'], 'routes': routes, 'recommended_id':recommend(routes),
            'forecast_start':start.isoformat(), 'heatmap':frames,
            'notice':'OSRM driving routes do not account for truck height, axle limits or road restrictions. Travel times exclude breaks and traffic.',
            'sources':['OSRM','Open-Meteo','OpenStreetMap'], 'generated_at': now.isoformat()}
