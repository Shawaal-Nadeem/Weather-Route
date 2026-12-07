import json
from datetime import datetime,timedelta,timezone
from unittest.mock import patch
from django.test import SimpleTestCase
from django.core.cache import cache
from .risk import classify,summarize,recommend
from .geometry import sample_route,METER_PER_MILE
from .providers import weather_at,ProviderError,forecast
from .service import plan_trip

class RiskTests(SimpleTestCase):
    def test_wind_boundaries_and_load(self):
        for wind,load,score in [(24.999,0,0),(25,0,1),(34.999,0,1),(35,40000,2),(35,40001,3),(44.999,40001,3),(45,30000,3),(45,30001,4),(54.999,0,3),(55,0,4),(65,10000,4)]:
            with self.subTest(wind=wind,load=load):self.assertEqual(classify(wind,0,0,load)['score'],score)
    def test_precipitation_boundaries(self):
        for rain,score in [(.099,0),(.1,1),(.249,1),(.25,2),(.499,2),(.5,3),(1,3),(1.001,4)]:
            self.assertEqual(classify(0,rain,0,0)['score'],score)
        for snow,score in [(.499,0),(.5,1),(.999,1),(1,2),(1.999,2),(2,3),(3,3),(3.001,4)]:
            self.assertEqual(classify(0,0,snow,0)['score'],score)
    def test_worst_condition_wins(self):
        self.assertEqual(classify(0,1.01,0,0)['level'],'No Travel')
        self.assertEqual(classify(30,.1,2.5,0)['score'],3)
    def test_missing_and_negative_not_safe(self):
        for v in [float('nan'),float('inf'),-1]:
            with self.assertRaises(ValueError):classify(v,0,0,0)
    def test_exposure_counts_once_and_worse_endpoint(self):
        points=[{'mile':0,'risk':{'score':0}},{'mile':25,'risk':{'score':2}},{'mile':51,'risk':{'score':3}}]
        s=summarize(points,51,3600)
        self.assertEqual(s['risk_miles']['High'],25)
        self.assertEqual(s['risk_miles']['Severe'],26)
        self.assertEqual(sum(s['risk_miles'].values()),51)
        self.assertAlmostEqual(s['average_risk'],128/51)
    def test_lexicographic_recommendation_and_blocking(self):
        def route(id,severe,high,avg,time,eligible=True):
            return {'id':id,'summary':{'risk_miles':{'Severe':severe,'High':high},'average_risk':avg,'duration_seconds':time,'eligible':eligible}}
        a=route('a',0,20,1,100);b=route('b',1,0,0,1);c=route('c',0,10,2,300);d=route('d',0,10,1,400);e=route('e',0,10,1,200);blocked=route('blocked',0,0,0,1,False)
        self.assertEqual(recommend([a,b,c,d,e,blocked]),'e')
        self.assertIsNone(recommend([blocked]))

class GeometryTests(SimpleTestCase):
    def route(self):
        return {'distance':60*METER_PER_MILE,'duration':7200,'geometry':{'coordinates':[[0,0],[1,0],[2,0]]},'legs':[{'annotation':{'distance':[30*METER_PER_MILE]*2,'duration':[1800,5400]}}]}
    def test_distance_and_segment_eta(self):
        p=sample_route(self.route(),10)
        self.assertEqual(len(p),7);self.assertEqual(p[3]['mile'],30)
        self.assertAlmostEqual(p[3]['elapsed_seconds'],1800)
        self.assertAlmostEqual(p[4]['elapsed_seconds'],3600)
        self.assertEqual(p[-1]['longitude'],2)
        self.assertEqual(p[-1]['elapsed_seconds'],7200)
    def test_partial_final_interval(self):
        p=sample_route(self.route(),25)
        self.assertEqual([round(x['mile']) for x in p],[0,25,50,60])
    def test_all_sampling_intervals(self):
        for spacing in (10,25,50):
            p=sample_route(self.route(),spacing)
            self.assertEqual(p[0]['mile'],0)
            self.assertAlmostEqual(p[-1]['mile'],60)
            self.assertTrue(all(b['mile']>a['mile'] for a,b in zip(p,p[1:])))

class ProviderTests(SimpleTestCase):
    def test_containing_hour_rate(self):
        series=[{'time':'2026-12-04T12:00Z','wind':20},{'time':'2026-12-04T13:00Z','wind':40}]
        target=datetime(2026,12,4,12,30,tzinfo=timezone.utc)
        self.assertEqual(weather_at(series,target)['wind'],40)
        with self.assertRaises(ProviderError):weather_at(series,target+timedelta(hours=2))
    @patch('routing.providers.fetch')
    def test_unit_conversion_and_liquid_rain_plus_showers(self,fetch):
        fetch.return_value={'hourly':{'time':['2026-12-04T12:00','2026-12-04T13:00'],'wind_speed_10m':[40,40],'rain':[.1,.1],'showers':[.2,.2],'snowfall':[2.54,2.54],'temperature_2m':[30,30]}}
        start=datetime(2026,12,4,12,tzinfo=timezone.utc)
        series=forecast([{'latitude':40,'longitude':-87}],start,start+timedelta(hours=1))[(40,-87)]
        self.assertAlmostEqual(series[0]['snow'],1)
        self.assertAlmostEqual(series[0]['rain'],.3)
        fetch.return_value['hourly']['wind_speed_10m'][0]=None
        with self.assertRaises(ProviderError):forecast([{'latitude':40,'longitude':-87}],start,start+timedelta(hours=1))

class ApiTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self.payload={'origin':'Chicago','destination':'Nashville','departure':(datetime.now(timezone.utc)+timedelta(hours=1)).isoformat(),'spacing':25,'load':34000}
    def test_health(self):self.assertEqual(self.client.get('/api/health').json()['status'],'ok')
    def test_invalid_input(self):
        for field,value in [('load','NaN'),('load',-1),('spacing',12),('origin',''),('departure','2020-01-01T00:00:00Z'),('departure','2026-12-04T12:00:00')]:
            p={**self.payload,field:value}
            self.assertEqual(self.client.post('/api/plan',json.dumps(p),content_type='application/json').status_code,400)
        self.assertEqual(self.client.post('/api/plan','[]',content_type='application/json').status_code,400)
        self.assertEqual(self.client.post('/api/plan','{bad',content_type='application/json').status_code,400)
    @patch('routing.views.plan_trip')
    def test_success_is_cached_and_provider_failure_visible(self,plan):
        plan.return_value={'routes':[],'mode':'live'}
        for _ in range(2):self.assertEqual(self.client.post('/api/plan',json.dumps(self.payload),content_type='application/json').status_code,200)
        self.assertEqual(plan.call_count,1)
        cache.clear();plan.side_effect=ProviderError('No forecast available')
        response=self.client.post('/api/plan',json.dumps(self.payload),content_type='application/json')
        self.assertEqual(response.status_code,502);self.assertEqual(response.json()['error'],'No forecast available')
    def test_wrong_method_and_content_type(self):
        self.assertEqual(self.client.get('/api/plan').status_code,405)
        self.assertEqual(self.client.post('/api/plan','x',content_type='text/plain').status_code,415)
    @patch('routing.service.providers.geocode')
    @patch('routing.service.providers.get_routes')
    @patch('routing.service.providers.forecast')
    def test_complete_planning_pipeline(self,forecast,routes,geocode):
        now=datetime.now(timezone.utc).replace(minute=0,second=0,microsecond=0)
        self.payload['departure']=(now+timedelta(hours=2)).isoformat()
        geocode.return_value={'name':'City','latitude':40,'longitude':-87}
        raw=GeometryTests().route();raw['geometry']['coordinates']=[[-87,40],[-86,40],[-85,40]]
        routes.return_value=[raw,raw,raw]
        def weather(points,start,end):
            series=[{'time':(start+timedelta(hours=h)).isoformat(),'wind':20,'rain':0,'snow':0,'temperature':50} for h in range(60)]
            return {(round(p['latitude'],3),round(p['longitude'],3)):series for p in points}
        forecast.side_effect=weather
        result=plan_trip(self.payload,now=now)
        self.assertEqual(len(result['routes']),3);self.assertEqual(len(result['heatmap']),49)
        self.assertEqual(result['recommended_id'],'route-1')
        self.assertAlmostEqual(sum(result['routes'][0]['summary']['risk_miles'].values()),60)
        self.assertEqual(result['routes'][0]['checkpoints'][-1]['eta'],(now+timedelta(hours=4)).isoformat())

class ProductionHttpTests(SimpleTestCase):
    def test_security_headers(self):
        response = self.client.get('/api/health')
        self.assertEqual(response['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(response['X-Frame-Options'], 'DENY')
        self.assertEqual(response['Referrer-Policy'], 'strict-origin-when-cross-origin')

    def test_missing_static_file_is_not_the_application_html(self):
        for path in ['/assets/not-found.js', '/images/not-found.webp', '/fonts/not-found.ttf']:
            self.assertEqual(self.client.get(path).status_code, 404)

    @patch('routing.views.plan_trip')
    def test_request_limit_and_retry_header(self, plan):
        cache.clear()
        plan.side_effect = ProviderError('Service unavailable')
        payload = {'origin':'Chicago','destination':'Nashville','departure':(datetime.now(timezone.utc)+timedelta(hours=1)).isoformat(),'spacing':25,'load':34000}
        for _ in range(5):
            self.assertEqual(self.client.post('/api/plan', json.dumps(payload), content_type='application/json').status_code,502)
        response=self.client.post('/api/plan',json.dumps(payload),content_type='application/json')
        self.assertEqual(response.status_code,429)
        self.assertEqual(response['Retry-After'],'60')
        self.assertEqual(plan.call_count,5)
        cache.clear()
