import os
from django.http import HttpResponse

class ApiMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        allowed = os.getenv('CORS_ORIGINS', '').split(',')
        origin = request.headers.get('Origin')
        response = HttpResponse(status=204) if request.method == 'OPTIONS' else self.get_response(request)
        if origin and origin in allowed:
            response['Access-Control-Allow-Origin'] = origin
            response['Vary'] = 'Origin'
            response['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
            response['Access-Control-Allow-Headers'] = 'Content-Type'
        return response
