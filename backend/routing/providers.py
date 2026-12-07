"""External services isolated here; errors never become fabricated route/weather data."""
import math
import hashlib
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import requests
from django.core.cache import cache

class ProviderError(Exception):
    pass

def fetch(url, params, ttl=600):
    key = 'provider:' + hashlib.sha256(requests.Request('GET', url, params=params).prepare().url.encode()).hexdigest()
    cached = cache.get(key)
    if cached is not None:
        return cached
    try:
        response = requests.get(url, params=params, timeout=(5, 35), headers={'User-Agent': 'WeatherRoute-assessment/1.0'})
        response.raise_for_status()
        data = response.json()
    except (requests.RequestException, ValueError) as exc:
        raise ProviderError('A data provider is unavailable or rate limited. Please try again shortly.') from exc
    if isinstance(data, dict) and data.get('error'):
        raise ProviderError('Weather provider rejected this forecast window.')
    cache.set(key, data, ttl)
    return data

def geocode(name):
    data = fetch('https://geocoding-api.open-meteo.com/v1/search', {'name': name, 'count': 1, 'language': 'en', 'format': 'json'}, 86400)
    results = data.get('results', [])
    if not results:
        raise ProviderError(f'No city found for “{name}”. Try a city name, such as Chicago.')
    item = results[0]
    return {'name': ', '.join(filter(None, [item['name'], item.get('admin1'), item.get('country_code')])), 'latitude': item['latitude'], 'longitude': item['longitude']}

def get_routes(origin, destination):
    base = os.getenv('OSRM_BASE_URL', 'https://router.project-osrm.org').rstrip('/')
    start = [origin['longitude'], origin['latitude']]
    end = [destination['longitude'], destination['latitude']]
    def query(points, alternatives):
        path = ';'.join(f'{lon:.6f},{lat:.6f}' for lon,lat in points)
        data = fetch(f'{base}/route/v1/driving/{path}', {'alternatives': alternatives, 'overview': 'full', 'geometries': 'geojson', 'annotations': 'distance,duration', 'steps': 'false'}, 3600)
        if data.get('code') != 'Ok':
            raise ProviderError('No drivable route found between these cities.')
        return data['routes']
    candidates = query([start, end], '3')
    def signature(r):
        return tuple(tuple(c) for c in r['geometry']['coordinates'])
    unique = {signature(r):r for r in candidates}
    # If alternatives are sparse, request real road routes via perpendicular corridor waypoints.
    if len(unique) < 3:
        dx,dy = end[0]-start[0], end[1]-start[1]
        norm = math.hypot(dx,dy) or 1
        offset = min(.8, max(.12, norm*.12))
        for sign in (-1,1):
            waypoint = [(start[0]+end[0])/2-sign*dy/norm*offset, (start[1]+end[1])/2+sign*dx/norm*offset]
            for route in query([start, waypoint, end], 'false'):
                unique.setdefault(signature(route), route)
            if len(unique) >= 3:
                break
    if len(unique) < 3:
        raise ProviderError('The routing provider found fewer than three distinct routes. Try cities farther apart.')
    return list(unique.values())[:3]

def forecast(points, start, end):
    keys = list(dict.fromkeys((round(p['latitude'],3), round(p['longitude'],3)) for p in points))
    def batch(chunk):
        data = fetch('https://api.open-meteo.com/v1/forecast', {
            'latitude': ','.join(str(k[0]) for k in chunk), 'longitude': ','.join(str(k[1]) for k in chunk),
            'hourly': 'wind_speed_10m,rain,showers,snowfall,temperature_2m',
            'wind_speed_unit': 'mph', 'precipitation_unit': 'inch', 'temperature_unit': 'fahrenheit',
            'timezone': 'UTC', 'start_hour': start.strftime('%Y-%m-%dT%H:00'), 'end_hour': end.strftime('%Y-%m-%dT%H:00')})
        data = data if isinstance(data,list) else [data]
        if len(data) != len(chunk):
            raise ProviderError('Incomplete forecast response; no recommendation was generated.')
        output = {}
        for key,item in zip(chunk,data):
            hourly = item.get('hourly',{})
            times = hourly.get('time',[])
            series = []
            for i,t in enumerate(times):
                vals = [hourly.get(field, [])[i] for field in ['wind_speed_10m','rain','showers','snowfall','temperature_2m']]
                if any(v is None or not math.isfinite(v) for v in vals):
                    raise ProviderError('Forecast has missing values; no recommendation was generated.')
                # Open-Meteo snowfall is centimetres even with precipitation_unit=inch.
                series.append({'time': t+'Z', 'wind': vals[0], 'rain': vals[1]+vals[2], 'snow': vals[3]/2.54, 'temperature': vals[4]})
            if len(series) < 2:
                raise ProviderError('Forecast does not cover the requested trip.')
            output[key] = series
        return output
    chunks = [keys[i:i+30] for i in range(0,len(keys),30)]
    output = {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        for result in pool.map(batch, chunks):
            output.update(result)
    return output

def weather_at(series, target):
    # Rates describe the preceding hour; use the containing hour's end, not the previous hour.
    for item in series:
        time = datetime.fromisoformat(item['time'].replace('Z','+00:00'))
        if time >= target:
            if time.timestamp()-target.timestamp() > 3600:
                break
            return {key: value for key,value in item.items() if key != 'time'}
    raise ProviderError('Forecast does not cover arrival at every checkpoint. Choose an earlier departure.')
