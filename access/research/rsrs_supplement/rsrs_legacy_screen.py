"""Reproduce the aggregate screen in Section 12.6 (standard library)."""
import csv
from collections import defaultdict, Counter
from pathlib import Path
p=Path(__file__).resolve().parent/'rsrs_counterfactual_results.csv'
g=defaultdict(list)
with p.open() as f:
 for r in csv.DictReader(f):
  k=tuple(r[x] for x in ('seed','augment','recapture','remove_h','remove_c'));g[k].append(int(r['completed']))
c=Counter()
for k,v in g.items():
 ref=g[k[:3]+('0','0')]
 if sum(v)>=12 and min(v)>=1 and sum(v)>=.95*sum(ref):c[k[3:]]+=1
assert dict(c)=={('0','0'):12,('0','1'):4,('1','0'):10,('1','1'):2}
print(dict(sorted(c.items())))
