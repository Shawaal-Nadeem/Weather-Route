import json
import hashlib
import logging
import math
from datetime import datetime, timedelta, timezone
from django.core.cache import cache
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import csrf_exempt
from .providers import ProviderError
from .service import plan_trip
logger = logging.getLogger(__name__)

def health(request):
    return JsonResponse({'status':'ok','service':'WeatherRoute API'})

def validate(data, now):
    if not isinstance(data,dict):
        raise ValueError('Expected a JSON object.')
    result = {}
    for field in ['origin','destination']:
        value = data.get(field)
        if not isinstance(value,str) or not 2 <= len(value.strip()) <= 120:
            raise ValueError(f'Enter a city name for {field}.')
        result[field] = value.strip()
    if result['origin'].lower() == result['destination'].lower():
        raise ValueError('Choose different origin and destination cities.')
    if data.get('spacing') not in (10,25,50) or isinstance(data.get('spacing'),bool):
        raise ValueError('Checkpoint spacing must be 10, 25 or 50 miles.')
    result['spacing'] = data['spacing']
    try:
        load = float(data['load'])
        if isinstance(data['load'], bool) or not math.isfinite(load) or not 0 <= load <= 100000:
            raise ValueError()
    except (KeyError,ValueError,TypeError):
        raise ValueError('Load must be between 0 and 100,000 lb.')
    result['load'] = load
    try:
        departure = datetime.fromisoformat(data['departure'].replace('Z','+00:00'))
        if departure.tzinfo is None:
            raise ValueError()
        if not now-timedelta(minutes=5) <= departure <= now+timedelta(hours=48):
            raise ValueError()
    except (KeyError,ValueError,TypeError,AttributeError):
        raise ValueError('Choose a departure within the next 48 hours, including a timezone.')
    result['departure'] = departure.isoformat()
    return result

# Public computation endpoint: JSON-only, no cookies, authentication or stored mutations.
@csrf_exempt
@require_http_methods(['POST'])
def plan(request):
    if request.content_type != 'application/json':
        return JsonResponse({'error':'Use application/json.'},status=415)
    try:
        payload = validate(json.loads(request.body),datetime.now(timezone.utc))
    except (ValueError,UnicodeDecodeError) as exc:
        return JsonResponse({'error':str(exc)},status=400)
    key = 'plan:'+hashlib.sha256(json.dumps(payload,sort_keys=True).encode()).hexdigest()
    saved = cache.get(key)
    if saved:
        return JsonResponse(saved)
    # Bounded process-local guard; production edge rate limiting is also recommended.
    limit_key = 'rate:'+request.META.get('REMOTE_ADDR','unknown')
    cache.add(limit_key, 0, 60)
    try:
        count = cache.incr(limit_key)
    except ValueError:
        cache.add(limit_key, 1, 60)
        count = 1
    if count > 5:
        response = JsonResponse({'error':'Too many trip requests. Try again in one minute.'},status=429)
        response['Retry-After'] = '60'
        return response
    try:
        result = plan_trip(payload)
    except ValueError as exc:
        return JsonResponse({'error':str(exc)},status=400)
    except ProviderError as exc:
        return JsonResponse({'error':str(exc)},status=502)
    except Exception:
        logger.exception('Unexpected planning failure')
        return JsonResponse({'error':'Trip planning failed. Please try again.'},status=500)
    cache.set(key,result,600)
    return JsonResponse(result)
