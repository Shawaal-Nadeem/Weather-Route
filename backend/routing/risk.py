"""Deterministic assessment rules. Rates are inches/hour; wind is mph."""
from math import isfinite

LEVELS = ['Low', 'Moderate', 'High', 'Severe', 'No Travel']

def classify(wind, rain, snow, load):
    if any(not isfinite(x) or x < 0 for x in (wind, rain, snow, load)):
        raise ValueError('Weather and load must be finite, non-negative numbers.')
    wind_risk = 4 if wind >= 55 else 3 if wind >= 45 else 2 if wind >= 35 else 1 if wind >= 25 else 0
    if wind >= 45 and load > 30000:
        wind_risk = 4
    elif wind >= 35 and load > 40000:
        wind_risk = max(wind_risk, 3)
    # Shared interval boundaries use the higher category, except the explicit > maxima.
    rain_risk = 4 if rain > 1 else 3 if rain >= .5 else 2 if rain >= .25 else 1 if rain >= .1 else 0
    snow_risk = 4 if snow > 3 else 3 if snow >= 2 else 2 if snow >= 1 else 1 if snow >= .5 else 0
    score = max(wind_risk, rain_risk, snow_risk)
    reasons = []
    if wind_risk == score and score:
        reasons.append(f'Wind {wind:.1f} mph' + ('; load rule applies' if (wind >= 45 and load > 30000) or (35 <= wind < 45 and load > 40000) else ''))
    if rain_risk == score and score:
        reasons.append(f'Rain {rain:.2f} in/hr')
    if snow_risk == score and score:
        reasons.append(f'Snow {snow:.2f} in/hr')
    return {'score': score, 'level': LEVELS[score], 'reason': '; '.join(reasons) or 'Below all weather thresholds'}

def summarize(checkpoints, distance_miles, duration_seconds):
    exposure = [0.0] * 5
    # A segment inherits the worse of its endpoints. Every mile is counted once.
    for a, b in zip(checkpoints, checkpoints[1:]):
        exposure[max(a['risk']['score'], b['risk']['score'])] += b['mile'] - a['mile']
    average = sum(i * value for i, value in enumerate(exposure)) / distance_miles if distance_miles else 0
    return {'risk_miles': dict(zip(LEVELS, exposure)), 'average_risk': average,
            'eligible': exposure[4] == 0 and all(c['risk']['score'] < 4 for c in checkpoints),
            'max_risk': max(c['risk']['score'] for c in checkpoints),
            'distance_miles': distance_miles, 'duration_seconds': duration_seconds}

def recommend(routes):
    eligible = [r for r in routes if r['summary']['eligible']]
    if not eligible:
        return None
    def key(route):
        s = route['summary']
        return (s['risk_miles']['Severe'], s['risk_miles']['High'], s['average_risk'], s['duration_seconds'])
    return min(eligible, key=key)['id']
