import itertools,csv,random,statistics
from pathlib import Path
POLICIES=['Professional','Market','Capital AI','Central AI','Distributed','RSRS']
def run(seed,shock,budget,consent,policy):
 r=random.Random(seed); tasks={}; done={}; used={}; events=[]; checks=0
 # each project has design, assay, independent replication, synthesis
 for p in range(4):
  for k,skill,deps in [('d','design',()),('a','assay',('d',)),('r','assay',('d',)),('s','synthesis',('a','r'))]:
   tasks[f'{p}{k}']=(skill,tuple(f'{p}{d}' for d in deps),r.randint(2,5),p%2)
 agents={'H0':({'design','synthesis'},0,12),'H1':({'assay','synthesis'},1,12),'H2':({'assay','design'},0,12),'H3':({'assay','synthesis'},1,12),'A0':({'design','synthesis'},0,18),'R0':({'assay'},0,18),'R1':({'assay'},1,18)}
 if policy in ('Professional','Market'): agents={k:v for k,v in agents.items() if k.startswith('H')}
 if shock: agents.pop('R0',None)
 remaining={k:v[2] for k,v in agents.items()}; money=budget; human=0; machine=0; private=0; generated=0; augmented=0
 # voluntary synthetic training, paid from same budget; no claim of biological effect
 if policy=='RSRS' and consent and money>=6:
  agents['H0'][0].add('novel'); money-=6; remaining['H0']-=3; human+=3; augmented=1
 while True:
  candidates=[]
  for t,(skill,deps,h,site) in tasks.items():
   if t in done or not all(d in done for d in deps):continue
   for a,(skills,loc,cap) in agents.items():
    if skill not in skills or (a=='H3' and not consent):continue
    if t.endswith('r') and t[:-1]+'a' in done and done[t[:-1]+'a']==a:continue
    if t.endswith('a') and t[:-1]+'r' in done and done[t[:-1]+'r']==a:continue
    if policy=='Professional' and loc!=site:continue
    if policy=='Distributed' and loc!=site and skill=='assay':continue
    ishuman=a.startswith('H'); cost=h*(2 if ishuman else 1)+(loc!=site)
    if remaining[a]<h or money<cost:continue
    # distinct heuristic priorities; no global optimality claim
    if policy=='Market': key=(cost,t,a)
    elif policy=='Capital AI': key=(cost/h,ishuman,t,a)
    elif policy=='Central AI': key=(t,cost,a)
    elif policy=='Distributed': key=(loc!=site,t,cost,a)
    elif policy=='RSRS': key=(t.endswith('s')==False,ishuman,cost,t,a)
    else:key=(t,a)
    candidates.append((key,t,a,cost,h))
  if not candidates:break
  _,t,a,cost,h=min(candidates); skill,deps,_,site=tasks[t]
  assert all(d in done for d in deps); assert skill in agents[a][0]; assert remaining[a]>=h and money>=cost; checks+=3
  done[t]=a; remaining[a]-=h; money-=cost; human+=h*a.startswith('H'); machine+=h*(not a.startswith('H')); private+=h*(not a.startswith('H') and policy in ('Capital AI','Central AI'))
  events.append((t,a,cost,h))
  # new question becomes eligible only after two completed projects and a novel capability
  if augmented and not generated and sum(k.endswith('s') for k in done)>=2:
   ds=tuple(k for k in done if k.endswith('s'))[:2];tasks['new'] = ('novel',ds,3,0);generated=1
 for p in range(4):
  if f'{p}a' in done and f'{p}r' in done: assert done[f'{p}a']!=done[f'{p}r'];checks+=1
 assert money>=0 and min(remaining.values())>=0;checks+=2
 return dict(seed=seed,shock=shock,budget=budget,consent=consent,policy=policy,base_done=sum(k!='new' for k in done),projects=sum(k.endswith('s') for k in done),human=human,machine=machine,private_hours=private,augmentation=augmented,new_proposed=generated,new_done=int('new' in done),unmet=len(tasks)-len(done),spent=budget-money,checks=checks)
def main():
 rows=[run(*v,p) for v in itertools.product(range(20),(0,1),(45,90),(0,1)) for p in POLICIES]
 with open(Path(__file__).with_name('rsrs_graph_results.csv'),'w') as f:
  w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
 for p in POLICIES:
  a=[r for r in rows if r['policy']==p];print(p,*[round(statistics.mean(r[k] for r in a),3) for k in ('base_done','projects','human','machine','private_hours','augmentation','new_proposed','new_done','unmet')])
 print(len(rows),sum(r['checks'] for r in rows))
if __name__=='__main__':main()
