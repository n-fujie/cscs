"""Reproduce the conditional persistence screen from the composite experiment."""
import csv
from collections import defaultdict
with open('rsrs_threshold_results.csv',newline='',encoding='utf-8') as f:
    rows=list(csv.DictReader(f))
result=[]
for h in (0,1):
    subset=[r for r in rows if r['policy']=='commons' and r['rm_p']=='1' and r['rm_h']==str(h) and r['CDT_local_proxy']=='1']
    full=sum(int(r['provider_6']) for r in subset)
    result.append(dict(rm_h=h,local_endpoint=len(subset),also_provider_6=full,not_provider_6=len(subset)-full))
assert [(r['local_endpoint'],r['also_provider_6']) for r in result]==[(192,128),(192,48)]
with open('rsrs_persistence_results.csv','w',newline='',encoding='utf-8') as f:
    w=csv.DictWriter(f,fieldnames=list(result[0]));w.writeheader();w.writerows(result)
print(result)
