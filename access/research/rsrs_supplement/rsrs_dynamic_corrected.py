import itertools, random,csv,statistics
from pathlib import Path

def run(seed,order,govern,augment,shock):
 r=random.Random(seed); cap=0.; pending=False; public=0.; rows=[]; checks=0
 for t in range(8):
  # matched exogenous draws, independent of policy choices
  draws=[r.random() for _ in range(40)]; consent=draws[0]>.25; outage=shock and draws[1]<.35
  cap=max(0,cap*.85); cap+=.7*pending*(draws[2]<.8); pending=False
  budget=42; human=0; done={}; attempted=set(); private=0; failures=0; new=0
  # common technology and ownership options; investment competes with production
  if govern=='shared' and budget>=8 and public<3: budget-=8;public+=1
  public=max(0,public-.15)
  if augment and consent and cap<1 and budget>=6: budget-=6;human+=2;pending=True
  agents={'H0':({'design','synthesis'},'h0',10),'H1':({'assay','synthesis'},'h1',10),'H2':({'assay','design'},'h2',10),'A':({'design','synthesis'},'model',12),'R':({'assay'},'lab',12),'S':({'assay'},'lab',12),'P':({'assay'},'public',int(public*5))}
  if cap>=.6: agents['H0'][0].add('novel')
  if outage: agents.pop('R');agents.pop('S')
  remaining={a:v[2] for a,v in agents.items()}; remaining['H0']-=2*pending; tasks={}
  for p in range(3):
   for k,s,d in [('d','design',()),('a','assay',('d',)),('r','assay',('d',)),('s','synthesis',('a','r'))]:tasks[f'{p}{k}']=(s,tuple(f'{p}{x}' for x in d),2+int(draws[3+p]*3))
  while True:
   if cap>=.6 and sum(k.endswith('s') for k in done)>=2 and 'new' not in tasks:tasks['new']=('novel',tuple(k for k in done if k.endswith('s'))[:2],3);new=1
   opts=[]
   for k,(s,deps,h) in tasks.items():
    if k in attempted or not all(d in done for d in deps):continue
    for a,(skills,domain,_) in agents.items():
     if s not in skills or remaining[a]<h or (a=='H0' and not consent):continue
     other=k[:-1]+('r' if k.endswith('a') else 'a')
     if k.endswith(('a','r')) and other in done and agents[done[other]][1]==domain:continue
     cost=h*(2 if a.startswith('H') else 1)
     if cost>budget:continue
     key=(cost,k,a) if order=='cost' else (not k.endswith('s'),k,cost,a)
     opts.append((key,k,a,cost,h))
   if not opts:break
   _,k,a,cost,h=min(opts);attempted.add(k);budget-=cost;remaining[a]-=h;human+=h*a.startswith('H');private+=h*(a in ('A','R','S'))
   # shared failure domain for robots, task-specific residual failures
   idx=list(tasks).index(k); success=draws[10+idx] < (.92 if a.startswith('H') else .85)
   if a in ('R','S') and draws[5]<.1:success=False
   if success:done[k]=a
   else:failures+=1
   assert budget>=0 and remaining[a]>=0 and all(d in done for d in tasks[k][1]);checks+=3
  projects=sum(k.endswith('s') for k in done); rows.append(dict(seed=seed,order=order,govern=govern,augment=augment,shock=shock,period=t,projects=projects,human=human,private=private,public=public,capacity=cap,new=new,new_done=int('new' in done),failures=failures,refusal=int(not consent),budget=budget,checks=checks))
 return rows
if __name__=='__main__':
 rows=[x for args in itertools.product(range(40),('cost','completion'),('private','shared'),(0,1),(0,1)) for x in run(*args)]
 with open(Path(__file__).with_name('rsrs_dynamic_corrected_results.csv'),'w') as f:w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
 for g,a in itertools.product(('private','shared'),(0,1)):
  s=[x for x in rows if x['govern']==g and x['augment']==a];print(g,a,*[round(statistics.mean(x[k] for x in s),3) for k in ('projects','human','private','new_done','failures')])
 print(len(rows),sum(x['checks'] for x in rows if x['period']==7))
