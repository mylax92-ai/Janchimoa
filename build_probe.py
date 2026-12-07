import re
s=open('index.html',encoding='utf-8').read()
a=s.index('\nconst DATA = {')
b=s.index('\nconst estPrice')
full=s[a:b]
m=re.search(r'\{\s*"id": "seobusan-shilla-stay".*?\n      \}', full, re.S)
entry=m.group(0)
data='''\nconst DATA = {
  "meta": {"verified_date": "2026-12-07"},
  "categories": {
    "장소·룸": [
      '''+entry+''',
      {"id":"theparty-mokhwa","lat":35.1567,"lng":129.0585,"name":"더파티 목화점","area":"중부","district":"부산진구 부전동","summary":"뷔페 연회장 · 돌잔치","purposes":["baek"],"price_min":48000,"price_unit":"person","price_status":"reported","capacity_min":50,"capacity_max":200,"private_room":true,"parking":"건물 주차","phone":"051-000-0000","photo":""}
    ]
  }
};'''
open('probe.html','w',encoding='utf-8').write(s[:a]+data+s[b:])
print('probe rebuilt')
