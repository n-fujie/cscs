"""Finite constructed RSRS countermodels. Python 3 standard library only.
All stocks, costs, success thresholds and rights events are stipulated.
Run this file to regenerate the CSVs and the small exact benchmark.
"""
from itertools import product
from functools import lru_cache
import csv, hashlib, math, statistics
from pathlib import Path
BASE=Path(__file__).resolve().parent
T=9; CUT=3; HOURS=8
STAGES=('design','assay','replicate','synth')
# Routes are physical components, not unified cognitive agents.
# Each measurement route has separately named sensing, calibration, inference and dataset domains.
ROUTES={
 'C':{'design':('Ccpu','Cmodel'),'assay':('Csensor','Ccal','Cmodel','Cdata'), 'synth':('Ccpu','Cmodel')},
 'P':{'design':('Pcpu','Pmodel'),'assay':('Psensor','Pcal','Pmodel','Pdata'), 'synth':('Pcpu','Pmodel')},
 'L':{'design':('H1','Lcpu'),'assay':('H1','Lsensor','Lcal','Ldata'), 'synth':('H1','Lcpu')},
 'H':{'design':('H0','Hcpu'),'assay':('H0','Hsensor','Hcal','Hdata'), 'synth':('H0','Hcpu')},
 'X':{'design':('H2','Xcpu'),'assay':('H2','Xsensor','Xcal','Xdata'), 'synth':('H2','Xcpu')},
}
# Matched randomness: no policy-dependent random-stream advancement.
def draw(*keys):
 return int.from_bytes(hashlib.sha256(repr(keys).encode()).digest()[:8],'big')/2**64

def write(name,rows):
 with open(BASE/name,'w',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)

def run(world,policy,rm_h,rm_p):
 seed,rich,shock,efficacy,authority,upstream,recap,loss,carry=world
 # All worlds share a finite material and financial opening endowment.
 cash=96. if rich else 64.; reserve=240. if rich else 126.; payer=260.; parts=7 if upstream else 2
 equip=1; health=1.; cap=0.; pending=False; state='active'; appeal=False; rule=0
 history=set(); rows=[]; offered=set(); h0_subsistence=0; exercised=False
 for t in range(T):
  removed_h=bool(rm_h and t>=CUT); removed_p=bool(rm_p and t>=CUT)
  # Finite financing: transfer between two ledgers, never create cash.
  opening=cash; reserve_open=reserve; payer_open=payer
  transfer=min(reserve,24 if rich else 16); reserve-=transfer; cash+=transfer
  # Basic provision is independent of research participation; record any unfunded gap.
  basic=min(cash,6); cash-=basic; h0_subsistence+=basic/3
  # Separate paid retainer from research assignment. Commons has no profit-conditioned employer relation.
  wage=0 if removed_h or policy=='commons' else min(cash,3)
  cash-=wage
  # Ordinary provider purchases and maintenance have different provenance.
  repairs=0; conventional=0; maint=0; invested=0
  if health<.82:
   if parts and cash>=2: parts-=1;cash-=2;maint+=2;health=min(1.,health+.35);repairs+=1
   elif not upstream and cash>=4: cash-=4;maint+=4;conventional+=1;health=min(1.,health+.35);repairs+=1
  if equip<2 and cash>=9 and (policy=='commons' or removed_p):
   cash-=9;invested=9;equip+=1
  health=max(0.,health-.11)
  # Explicit participation and appeal state machine. Re-entry never depends on a historical score.
  prior=state; event='none'; resolved=0; reentry=0; appealed=0; refusal=0
  if t==2: state='refused'; event='refusal'; refusal=1
  elif t==3 and state=='refused': state='exited';event='exit'
  elif t==4 and state=='exited': state='appeal_pending';appeal=True;appealed=1;event='appeal'
  elif state=='appeal_pending' and authority: state='eligible';appeal=False;resolved=1;event='appeal_resolved'
  elif state=='eligible': state='active';reentry=1;event='reentry'
  # A real rule change in the model (not a flag only): on a successful appeal, reserve independent routes first.
  if resolved and policy=='commons': rule=1
  # Optional, delayed augmentation shared by both policies. Capacity is an abstract retained test proxy.
  cap=max(0.,.86*cap+(.65 if pending and draw(seed,t,'train_success')<efficacy else 0.))
  pending=False; training=0
  h=[HOURS,HOURS,HOURS]
  if t< T-1 and cap<1.1 and cash>=4 and draw(seed,t,'consent_H2')>.35:
   cash-=4;training=2;h[2]-=2;pending=True
  hours=h.copy(); active=(state=='active'); h0_active=not removed_h
  # Current-period capacity ledger; joint bundles require all components simultaneously.
  available={c:0 for v in ROUTES.values() for z in v.values() for c in z}
  for a,n in [('H0',h[0] if h0_active else 0),('H1',h[1] if active else 0),('H2',h[2])]:available[a]=n
  c_ok=health>=.55 and not(shock and draw(seed,t,'commons_outage')<.16)
  p_ok=not removed_p and not(shock and draw(seed,t,'private_outage')<.22)
  # Provider imposes a margin rule: a loss-making mandatory project is not accepted when no alternative mandate exists.
  # Commons can fund this mandatory project from its reserve, irrespective of private sales.
  for a,v in ROUTES.items():
   for z in v.values():
    for c in z:
     if c.startswith('H') and c in ('H0','H1','H2'):continue
     available[c]= (equip*4 if c_ok else 0) if a=='C' else (8 if p_ok else 0) if a=='P' else (4 if a in ('L','H') else (4 if cap>=.55 else 0))
  # Common model/data provenance risk: the C and P paths can share an upstream calibration standard.
  def domain(a):
   return {a+'-sensor',a+'-cal',a+'-inference',('shared-reference' if shock and a in ('C','P') else a+'-data')}
  # Exact existence test for one core project at the opening allocation state.
  # Ignore prices and the market-admission rule, but retain available capacity, withdrawal,
  # shared provenance, and the stipulated stage acceptance draws. No future forecast.
  def calibrated(a,s):
   return draw(seed,t,a,s,'calibration') < (.98 if a in ('C','P') else .96)
  def technical_core():
   rem=available.copy()
   def dfs(i,assay):
    if i==4:return True
    s=STAGES[i]
    for a in ROUTES:
     z=ROUTES[a]['assay' if s=='replicate' else s]
     if any(rem[c]<1 for c in z) or (s=='replicate' and domain(a)&domain(assay)):continue
     if not calibrated(a,s):continue
     for c in z:rem[c]-=1
     ok=dfs(i+1,a if s=='assay' else assay)
     for c in z:rem[c]+=1
     if ok:return True
    return False
   return int(dfs(0,None))
  tech_core=technical_core()
  # Candidate cost is fully charged to the operating ledger; provider fees are transfers to specified capital.
  costs={'C':2,'P':3,'L':3,'H':3,'X':3}
  spent=0; fees=0; done={}; used=[]; failed=0; checks=0; raw=0; attempted=set(); completed=0; changed_choices=0
  projects=(0,1); mandatory_loss=bool(loss and t%3==0)
  def options():
   ans=[]
   for j in projects:
    for s in STAGES:
     key=(j,s)
     if key in attempted:continue
     deps=() if s=='design' else ('design',) if s in ('assay','replicate') else ('assay','replicate')
     if not all((j,d) in done for d in deps):continue
     # A compulsory valorisation rule can block the non-remunerative question even with available capacity.
     if policy=='provider' and mandatory_loss and j==0:continue
     for a in ROUTES:
      z=ROUTES[a]['assay' if s=='replicate' else s]
      other=(j,'replicate' if s=='assay' else 'assay')
      if s in ('assay','replicate') and other in done and domain(a)&domain(done[other]):continue
      cost=costs[a]
      if cash<cost or any(available[c]<1 for c in z) or not calibrated(a,s):continue
      # Do not spend the basic provision twice; independent replication receives priority after successful amendment.
      order=((0 if s=='replicate' else 1),j,STAGES.index(s),cost,a) if policy=='commons' and rule else (j,STAGES.index(s),cost,a) if policy=='commons' else (cost,j,STAGES.index(s),a)
      ans.append((order,key,a,z,cost,deps))
   return ans
  while True:
   opts=options()
   if not opts:break
   chosen=min(opts)
   if rule:
    incumbent=min(opts,key=lambda o:(o[1][0],STAGES.index(o[1][1]),o[4],o[2]))
    if chosen[1:3]!=incumbent[1:3]:changed_choices+=1;exercised=True
   _,key,a,z,cost,deps=chosen
   attempted.add(key);cash-=cost;spent+=cost;fees+=cost if a=='P' else 0;used.append(a)
   for c in z:available[c]-=1
   for c in ('H0','H1','H2'):
    if c in z:hours[int(c[1])]-=1
   checks+=1;assert cash>=-1e-9 and all(available[c]>=0 for c in z) and all((key[0],d) in done for d in deps)
   success=draw(seed,t,key,a,'residual')<(.97 if a in ('C','P') else .94)
   if success:done[key]=a
   else:failed+=1
  for j in projects:
   if (j,'assay') in done and (j,'replicate') in done:
    checks+=1;assert not domain(done[j,'assay'])&domain(done[j,'replicate'])
   if (j,'synth') in done:completed+=1;history.add((t,j,done[j,'assay'],done[j,'replicate']))
  raw=len(done)
  # Protected time, recapture, rest and voluntary exploratory activity have distinct uses.
  # Hypothesised carry-over: rest and exploratory practice contribute to a bounded next-period test proxy.
  recaptured=[0]*3; voluntary=0; rest=0
  for i in range(3):
   if (i!=0 or h0_active) and (i!=1 or active):
    recaptured[i]=int(hours[i]*recap);hours[i]-=recaptured[i]
   # H2 may voluntarily use a unit for non-assigned practice; no effect on basic provision.
   if i==2 and hours[i]>=1 and draw(seed,t,'practice')>.5:
    voluntary+=1;hours[i]-=1
   rest+=hours[i]
  # Separate biological claims from toy numerical proxy. This is an assumption, not an ON10 effect estimate.
  # Search over unordered pairs of validated outputs and a newly retained discriminator;
  # no novelty claim: executable candidate contrasts only. Bounded to one paid test per period.
  candidates={}
  if cap>=.55:
   pool=sorted(history)
   for i,x in enumerate(pool):
    for y in pool[i+1:]:
     if x[1]==y[1] or set(x[2:])==set(y[2:]):continue
     pair=sorted((x,y),key=lambda z:z[1]);signature=tuple(tuple(sorted(z[2:])) for z in pair)
     if signature not in offered and signature not in candidates:candidates[signature]=(x,y)
  novel=0; novel_test=0; novel_pass=0; novel_cost=0; parents=''; contrast_signature=''
  if candidates and cash>=2 and hours[2]>=1:
   sig=min(candidates);parents=repr(candidates[sig]);contrast_signature=repr(sig);offered.add(sig);novel=1;novel_test=1;cash-=2;novel_cost=2;hours[2]-=1;rest-=1
   novel_pass=int(draw(seed,t,sig,'contrast')<.7)
  cap=min(1.6,cap+carry*(0.04*voluntary+0.015*hours[2]))
  # Explicit limited payer escrow; revenue to provider only for marketable completions.
  marketable=completed-int((0,'synth') in done and mandatory_loss)
  income=min(payer,marketable*12) if policy=='provider' else 0
  payer-=income;cash+=income
  # Provider surplus proxy (receipts less direct operation, retainer and reinvestment/maintenance costs).
  # Not a measure of Marxian surplus value. The equipment provider is an external vendor.
  private_net=income-spent-wage-maint-invested-novel_cost-training*2-basic if policy=='provider' else 0
  # Gate records; full tests compare matched trajectories after execution.
  control=int(policy=='commons' and authority and rule==1 and exercised and state in ('eligible','active'))
  # H1 is the claimant, independently of the H0 withdrawal intervention.
  material=int(basic==6 and health>=.55 and (parts>0 or (not upstream and cash>=4)) and cash+reserve>=16)
  nonval=int(policy=='commons' and (not mandatory_loss or (0,'synth') in done) and income==0)
  upstream_ok=int(conventional==0 and upstream==1 and 'P' not in used)
  # Verify no unaccounted cash creation and each person's complete time allocation.
  checks+=4;assert abs(cash-(opening+transfer-basic-wage-maint-invested-training*2-spent-novel_cost+income))<1e-8
  assert abs(reserve-(reserve_open-transfer))<1e-8 and abs(payer-(payer_open-income))<1e-8 and cash>=-1e-8
  work=[h[i]-available['H'+str(i)] if (i!=0 or h0_active) and (i!=1 or active) else 0 for i in range(3)]
  # H0 unavailable capacity is not labour. All h0 time is unassigned in that case.
  for i in range(3):
   checks+=1;assert work[i]>=0 and HOURS==work[i]+(training if i==2 else 0)+recaptured[i]+hours[i]+((voluntary+novel_test) if i==2 else 0)
  assert (basic==6 or (not used and training==0 and novel_test==0))
  assert basic<=6 and (not removed_p or 'P' not in used) and (h0_active or 'H' not in used) and (active or 'L' not in used)
  rows.append(dict(seed=seed,rich=rich,shock=shock,efficacy=efficacy,authority=authority,upstream=upstream,recap=recap,loss=loss,carry=carry,policy=policy,rm_h=rm_h,rm_p=rm_p,t=t,tech_core=tech_core,core=int((0,'synth') in done),completed=completed,stages=raw,validated_routes=';'.join(f'{j}:{s}:{a}' for (j,s),a in sorted(done.items())),failed=failed,composite=sum(a in ('C','P') for a in used),human=sum(work),training=training,practice=voluntary,recaptured=sum(recaptured),residual=sum(hours),cap=round(cap,6),candidate_pool=len(candidates),candidate=novel,parents=parents,signature=contrast_signature,contrast_test=novel_test,contrast_pass=novel_pass,state=state,event=event,appeal=appealed,resolved=resolved,reentry=reentry,rule=rule,changed_choices=changed_choices,basic=basic,suspended=int(basic<6),cash=round(cash,6),reserve=round(reserve,6),payer=round(payer,6),health=round(health,6),parts=parts,repair=repairs,conventional=conventional,provider_used=used.count('P'),provider_fees=fees,private_net=private_net,material=material,control=control,nonval=nonval,upstream_ok=upstream_ok,checks=checks))
 return rows

def gates(allrows):
 from collections import defaultdict
 by=defaultdict(list)
 keys=('seed','rich','shock','efficacy','authority','upstream','recap','loss','carry','policy','rm_h','rm_p')
 for r in allrows:by[tuple(r[k] for k in keys)].append(r)
 result=[]
 for key,rows in by.items():
  seed,rich,shock,eff,auth,up,recap,loss,carry,policy,h,p=key
  ref=by[key[:-2]+(0,p)];a=rows[CUT:];b=ref[CUT:]
  # Separate route existence from executed fixed-core/relative coverage at each cycle.
  passs=[x['core']==1 and x['completed']>=.95*y['completed'] for x,y in zip(a,b)]
  technical=int(a[0]['tech_core']);durable=int(all(x['tech_core'] for x in a)); rel=int(sum(x['completed'] for x in a)>=.95*sum(x['completed'] for x in b))
  # RDT applies only to H0 employer relation. Match holding provider withdrawal constant.
  keep=by[key[:-2]+(0,p)][CUT:];remove=by[key[:-2]+(1,p)][CUT:]
  # Comparison excludes alternatives not in the finite retain/remove set; never infer actual exclusion.
  econ=int(sum(x['private_net'] for x in remove)>sum(x['private_net'] for x in keep)) if policy=='provider' else ''
  inst=int(auth==1) if policy=='provider' else ''
  rdt_capacity=int(bool(h and technical and durable and econ==1 and inst==1)) if policy=='provider' else ''
  rdt=int(bool(rdt_capacity and all(passs))) if policy=='provider' else ''
  # CDT distinguishes replacement of named provider from command and reproduction independence.
  provider_ref=by[key[:-2]+(h,0)][CUT:];provider=int(p and all(x['core'] and x['completed']>=.95*y['completed'] and x['provider_used']==0 for x,y in zip(a,provider_ref)));mat=int(all(x['material'] for x in a))
  # Authority tested after appeal resolves; use declared final 3 cycles for joint CDT test, not retrospective attribution.
  win=rows[-3:];refwin=by[key[:-2]+(h,0)][-3:];sc=int(all(x['core'] and x['completed']>=.95*y['completed'] for x,y in zip(win,refwin)))
  cm=int(all(x['control'] for x in win));m3=int(all(x['material'] for x in win));nv=int(all(x['nonval'] for x in win));u=int(all(x['upstream_ok'] for x in win))
  prov3=int(p and sc and all(x['provider_used']==0 for x in win));local=int(prov3 and m3 and cm and nv);wide=int(local and u)
  result.append(dict(zip(keys,key))|dict(T=technical,D=durable,executed_science_6=int(all(passs)),relative_total=rel,E=econ,I=inst,RDT_capacity_proxy=rdt_capacity,RDT=rdt,observed_exclusion='unknown',provider_6=provider,material_6=mat,science_3=sc,provider_3=prov3,material_3=m3,control_3=cm,nonval_3=nv,upstream_3=u,CDT_local_proxy=local,CDT_wider_proxy=wide))
 return result

def exact_benchmark():
 # Independent ready-batch set packing, no precedence or future uncertainty in this oracle.
 # Each job has three possible bundles, with resource overlap and costs. Compare identical feasibility.
 rows=[]
 for seed in range(64):
  jobs=[]
  for j in range(5):
   opts=[]
   for k in range(3):
    a=int(draw(seed,j,k,'a')*4); b=(a+1+int(draw(seed,j,k,'b')*3))%4
    cost=1+int(draw(seed,j,k,'cost')*4);opts.append(((a,b),cost))
   jobs.append(opts)
  budget=8;cap=(2,2,2,2)
  @lru_cache(None)
  def best(i,c,b):
   if i==len(jobs):return 0
   ans=best(i+1,c,b)
   for z,cost in jobs[i]:
    if cost<=b and all(c[x]>0 for x in z):
     cc=list(c)
     for x in z:cc[x]-=1
     ans=max(ans,1+best(i+1,tuple(cc),b-cost))
   return ans
  exact=best(0,cap,budget);c=list(cap);b=budget;seen=set()
  for cost,j,z in sorted((cost,j,z) for j,opts in enumerate(jobs) for z,cost in opts):
   if j in seen or cost>b or any(c[x]<=0 for x in z):continue
   seen.add(j);b-=cost
   for x in z:c[x]-=1
  greedy=len(seen);assert greedy<=exact
  rows.append(dict(seed=seed,greedy=greedy,exact=exact,gap=exact-greedy))
 return rows

if __name__=='__main__':
 worlds=list(product(range(4),(0,1),(0,1),(.55,.9),(0,1),(0,1),(0,.5),(0,1),(0,1)))
 rows=[r for w,p,h,c in product(worlds,('provider','commons'),(0,1),(0,1)) for r in run(w,p,h,c)]

 from collections import defaultdict
 pre=defaultdict(list)
 for r in rows:
  if r['t']<CUT:pre[tuple(r[k] for k in ('seed','rich','shock','efficacy','authority','upstream','recap','loss','carry','policy','t'))].append({k:v for k,v in r.items() if k not in ('rm_h','rm_p')})
 assert all(len(v)==4 and all(x==v[0] for x in v) for v in pre.values())
 gs=gates(rows);xs=exact_benchmark();write('rsrs_composite_results.csv',rows);write('rsrs_threshold_results.csv',gs);write('rsrs_exact_results.csv',xs)
 print('worlds',len(worlds),'trajectories',len(gs),'records',len(rows),'assertion groups',sum(r['checks'] for r in rows))
 for p in ('provider','commons'):
  a=[r for r in rows if r['policy']==p];print(p,{k:round(statistics.mean(x[k] for x in a),3) for k in ('completed','human','composite','training','practice','recaptured','residual','cap','candidate','contrast_pass','basic','resolved','reentry')})
 for p,h,c in product(('provider','commons'),(0,1),(0,1)):
  a=[r for r in gs if (r['policy'],r['rm_h'],r['rm_p'])==(p,h,c)];print(p,h,c,len(a),{k:sum(x[k] for x in a if x[k]!='') for k in ('T','D','E','I','RDT','provider_3','material_3','control_3','nonval_3','upstream_3','CDT_local_proxy','CDT_wider_proxy')})
 print('exact',len(xs),sum(x['gap']>0 for x in xs),statistics.mean(x['greedy'] for x in xs),statistics.mean(x['exact'] for x in xs))
