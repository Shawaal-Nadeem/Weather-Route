import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DEBUG = os.getenv('DEBUG', 'true').lower() == 'true'
SECRET_KEY = os.getenv('SECRET_KEY', 'local-development-only-change-in-production')
if not DEBUG and (len(SECRET_KEY) < 50 or SECRET_KEY.startswith(('local-development', 'replace-with'))):
    raise RuntimeError('Set a random SECRET_KEY of at least 50 characters in production.')

hosts = os.getenv('ALLOWED_HOSTS', 'localhost,127.0.0.1' if DEBUG else '').split(',')
hosts.extend(filter(None, [os.getenv('RENDER_EXTERNAL_HOSTNAME'), os.getenv('VERCEL_URL'), os.getenv('VERCEL_PROJECT_PRODUCTION_URL')]))
ALLOWED_HOSTS = list(dict.fromkeys(host.strip() for host in hosts if host.strip()))
if not DEBUG and not ALLOWED_HOSTS:
    raise RuntimeError('Set ALLOWED_HOSTS to the deployment hostname.')

INSTALLED_APPS = ['django.contrib.staticfiles', 'routing']
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'config.middleware.ApiMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]
ROOT_URLCONF = 'config.urls'
WSGI_APPLICATION = 'config.wsgi.application'
STATIC_URL = '/assets/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STATICFILES_DIRS = [BASE_DIR.parent / 'dist' / 'assets'] if (BASE_DIR.parent / 'dist' / 'assets').exists() else []
# Vite copies public images and fonts beside assets. Serve those through WhiteNoise too.
WHITENOISE_ROOT = BASE_DIR.parent / 'dist'
WHITENOISE_MIMETYPES = {'.ttf': 'font/ttf', '.webp': 'image/webp'}
STORAGES = {'staticfiles': {'BACKEND': 'whitenoise.storage.CompressedManifestStaticFilesStorage'}}
USE_TZ = True
TIME_ZONE = 'UTC'
DATA_UPLOAD_MAX_MEMORY_SIZE = 32768
CACHES = {'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'weather-route', 'OPTIONS': {'MAX_ENTRIES': 5000}}}
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SECURE_SSL_REDIRECT = os.getenv('SECURE_SSL_REDIRECT', str(not DEBUG)).lower() == 'true'
SECURE_HSTS_SECONDS = int(os.getenv('SECURE_HSTS_SECONDS', '0' if DEBUG else '3600'))
SECURE_HSTS_INCLUDE_SUBDOMAINS = False
SECURE_HSTS_PRELOAD = False
SECURE_REFERRER_POLICY = 'strict-origin-when-cross-origin'
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
X_FRAME_OPTIONS = 'DENY'
