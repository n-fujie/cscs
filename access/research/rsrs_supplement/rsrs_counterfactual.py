import csv,itertools,random,statistics
from pathlib import Path
# Constructed matched intervention, not a forecast. All amounts are abstract units.
def run(seed,remove_h,remove_c,augment,recapture):
 r=random.Random(seed); stock=2.; cash=35.; cap=[0.,0.,0.]; pending=[False]*3; backlog=[]; rows=[]
 for t in range(8):
  u=[r.random() for _ in range(100)]; cash+=18; stock*=.9
  if cash>=8 and stock<4: cash-=8;stock+=1
  hours=[8.,8.,8.]; training=[0]*3; work=[0]*3; extra=[0]*3
  for i in range(3):
   cap[i]=cap[i]*.85+.7*pending[i]*(u[i]<.8);pending[i]=False
   if augment and not (remove_h and i==0) and u[3+i]>.25 and cap[i]<1 and cash>=4:
    cash-=4;hours[i]-=2;training[i]=2;pending[i]=True
  # Removing H0 removes research participation, not subsistence or existence.
  active=[not(remove_h and i==0) and u[6+i]>.2 for i in range(3)]
  backlog.extend([ [t,j,0,[]] for j in range(2)])
  public=int(stock*3); private=0 if remove_c or u[9]<.2 else 12
  completed=0; novel=0; spend=0
  # stages design, assay, independent assay, synthesis; distinct failure domains
  for job in backlog[:]:
   while job[2]<4:
    s=job[2]; opts=[]
    if public>=2 and cash>=2:opts.append((2,'public',-1))
    if private>=2 and cash>=3:opts.append((3,'private',-1))
    for i in range(3):
     if active[i] and hours[i]>=2 and cash>=4 and (s!=1 or i!=0):opts.append((4,'H'+str(i),i))
    opts=[o for o in opts if s!=2 or o[1]!=job[3][-1]]
    if not opts:break
    cost,a,i=min(opts);cash-=cost;spend+=cost
    if a=='public':public-=2
    elif a=='private':private-=2
    else:hours[i]-=2;work[i]+=2
    # keyed common random draw, shared facility shock
    success=random.Random(seed*100000+t*1000+job[0]*20+job[1]*5+s).random()<.9
    if a=='public' and u[10]<.1:success=False
    if not success:break
    job[3].append(a);job[2]+=1
   if job[2]==4:completed+=1;backlog.remove(job)
  # Optional novel task requires two completed projects and formed capability.
  for i in range(3):
   if completed>=2 and active[i] and cap[i]>=.6 and hours[i]>=2 and cash>=2:
    hours[i]-=2;work[i]+=2;cash-=2;novel+=1;break
  for i in range(3):
   if active[i]:extra[i]=int(hours[i]*recapture);hours[i]-=extra[i]
   assert abs(hours[i]+training[i]+work[i]+extra[i]-8)<1e-9 and hours[i]>=0
  assert cash>=0 and public>=0 and private>=0
  rows.append(dict(seed=seed,remove_h=remove_h,remove_c=remove_c,augment=augment,recapture=recapture,period=t,completed=completed,backlog=len(backlog),work=sum(work),training=sum(training),recaptured=sum(extra),free=sum(hours),novel=novel,cash=round(cash,6),stock=round(stock,6)))
 return rows
if __name__=='__main__':
 rows=[x for args in itertools.product(range(40),(0,1),(0,1),(0,1),(0,.5)) for x in run(*args)]
 with open(Path(__file__).with_name('rsrs_counterfactual_results.csv'),'w') as f:w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
 for h,c in itertools.product((0,1),repeat=2):
  a=[x for x in rows if x['remove_h']==h and x['remove_c']==c];print(h,c,*[round(statistics.mean(x[k] for x in a),3) for k in ('completed','backlog','work','training','free','novel')])
 print(len(rows))
