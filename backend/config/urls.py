from pathlib import Path
from django.http import FileResponse, JsonResponse
from django.urls import path, re_path
from routing.views import plan, health


def index(request):
    file = Path(__file__).resolve().parents[2] / 'dist' / 'index.html'
    if not file.exists():
        return JsonResponse({'error': 'Application is temporarily unavailable.'}, status=503)
    response = FileResponse(file.open('rb'), content_type='text/html')
    response['Cache-Control'] = 'no-cache'
    return response


urlpatterns = [
    path('api/health', health),
    path('api/plan', plan),
    re_path(r'^(?!api/|assets/|images/|fonts/).*$', index),
]
