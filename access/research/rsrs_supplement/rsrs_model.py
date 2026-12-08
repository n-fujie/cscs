import itertools, csv
from pathlib import Path
# Constructed task-hour model; no empirical calibration.
rows=[]
for demand,auto,shock,capacity,protection in itertools.product((80,120),(0.25,0.75),(0,0.4),(40,80),(0,1)):
 for policy in ('Professional','Market','Capital AI','Central AI','Distributed','RSRS'):
  enabled=policy not in ('Professional','Market')
  machine=min(demand*auto,capacity)*(1-shock) if enabled else 0
  human=min(100,demand-machine)
  unmet=max(0,demand-machine-human)
  saved=max(0,min(100,demand)-human)
  share={'Professional':0,'Market':0,'Capital AI':0,'Central AI':0.25,'Distributed':0.5,'RSRS':0.75}[policy]
  free=saved*share
  extra=saved-free
  access=1 if protection or policy=='RSRS' else max(0,1-saved/100)
  # RSRS protection is an assumed funded policy, not an inferred outcome.
  assert abs(machine+human+unmet-demand)<1e-8
  assert abs(free+extra-saved)<1e-8
  assert 0<=access<=1 and human<=100
  rows.append(dict(policy=policy,demand=demand,automation=auto,shock=shock,capacity=capacity,protection=protection,machine=machine,human=human,unmet=unmet,free=free,access=access))
for p in dict.fromkeys(r['policy'] for r in rows):
 a=[r for r in rows if r['policy']==p]; print(p,len(a),*[round(sum(r[k] for r in a)/len(a),3) for k in ('human','unmet','free','access')])
with open(Path(__file__).with_name('rsrs_results.csv'),'w') as f:
 w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
