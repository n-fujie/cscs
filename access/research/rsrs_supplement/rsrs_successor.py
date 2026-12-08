"""Finite paired stress fixture, not a model of empirical physiology or capital abolition.
Run with Python 3 standard library. Outputs period traces and window summaries.
"""
import csv, itertools, hashlib
from collections import defaultdict
from pathlib import Path

T=12; CUT=3; RESET=6; WINDOW=3
FACTORS=('high','funded','delay','upstream','shock','signal','rm_h')
MODES=(('intact',0),('record',0),('record',1),('power',0),('power',1),('category',0),('category',1))

def noise(*key):
    return (int.from_bytes(hashlib.sha256(repr(key).encode()).digest()[:4],'big')/2**32-.5)*.2

def run(world, mode, restore, withdraw):
    high,funded,delay,upstream,shock,signal,rm_h=world
    cash=40 if high else 18; escrow=48 if funded else 0
    stock={'local':15 if high else 9,'provider':0,'upstream':0}
    warehouse=90 if high else 30; pending=[]; health=3
    record=power=recognise=1; validated=adopted=0; rows=[]
    for t in range(T):
        opening=cash; esc0=escrow; s0=sum(stock.values()); w0=warehouse; p0=sum(q for _,_,q in pending)
        delivered=used=spent=transfer=local_order=private_order=up_order=0
        taken=dict.fromkeys(stock,0); repair=restoration=0
        for due,source,q in list(pending):
            if due==t:
                stock[source]+=q; delivered+=q; pending.remove((due,source,q))
        def pay(n):
            nonlocal cash,spent
            assert n>=0 and cash>=n
            cash-=n; spent+=n
        def consume(n):
            nonlocal used
            assert sum(stock.values())>=n
            for source in ('local','provider','upstream'):
                q=min(stock[source],n);stock[source]-=q;taken[source]+=q;used+=q;n-=q
            assert n==0
        if cash<10:
            transfer=min(escrow,9); cash+=transfer;escrow-=transfer
        # Finite, delayed orders. The reserve is an assumed committed endowment, not generated revenue.
        if sum(stock.values())+sum(q for _,_,q in pending)<10 and warehouse>=6 and cash>=3:
            pay(3); warehouse-=6; local_order=6; pending.append((t+delay,'local',6))
        provider_open=not (withdraw and t>=CUT)
        if sum(stock.values())<3 and provider_open and cash>=5:
            pay(5);stock['provider']+=6;delivered+=6;private_order=6
        elif sum(stock.values())<3 and upstream and cash>=6:
            pay(6);stock['upstream']+=6;delivered+=6;up_order=6
        basic=min(3,sum(stock.values()));consume(basic)
        # An outage can impair repair capacity; repair is a paid material operation.
        health=max(0,health-(shock if t==RESET else int(t in (2,6,9))))
        if basic==3 and health<2 and sum(stock.values())>=1 and cash>=1:
            pay(1);consume(1);health=min(3,health+2);repair=1
        # The successor changes one register only; independent witness is outside the internal log.
        if t==RESET:
            if mode=='record':record=0
            if mode=='power':power=0
            if mode=='category':recognise=0
        if t>RESET and restore and basic==3:
            if mode=='record' and not record and cash>=1:
                pay(1);record=1;restoration=1
            elif mode=='power' and not power and cash>=3 and sum(stock.values())>=1:
                pay(3);consume(1);power=1;restoration=1
            elif mode=='category' and not recognise and power and cash>=2:
                pay(2);recognise=1;restoration=1
        # A bounded, harmless witness challenge has two feasible proposed priorities.
        # Collective requests in the category-reset fixture have a new schema.
        collective=int(t>=RESET)
        detected=int(not collective or recognise)
        requested='independent_check'; incumbent='throughput'
        selected=requested if power and detected else incumbent
        control=int(selected==requested and selected!=incumbent)
        # This is a sandbox governance probe; no nonconsensual optional action is executed.
        # Core tasks are independently pre-authorised and require two stipulated independent routes.
        core=0; route_a=''; route_b=''; c_cost=1+int(rm_h and t>=CUT); m_cost=2+int(rm_h and t>=CUT)
        if basic==3 and health>=2 and cash>=c_cost and sum(stock.values())>=m_cost:
            pay(c_cost);consume(m_cost);core=1
            route_a='alternate_calibration' if rm_h and t>=CUT else 'researcher_calibration';route_b='independent_reference'
        # Candidate contrast: independent constructed channels discriminate a latent binary signal.
        # Validation changes a bounded method, not the action grammar. Held-out checks are separate.
        tested=passed=amended=followup=followpass=0; a=b=''; heldout=''
        prev_valid=validated
        if core and not validated and t>=1 and cash>=1 and sum(stock.values())>=1 and control:
            pay(1);consume(1);tested=1
            a=round(signal+noise(world,t,'A'),6);b=round(signal+noise(world,t,'B'),6)
            passed=int(a>=.5 and b>=.5 and abs(a-b)<=.3)
            validated=max(validated,passed)
        if prev_valid and control and not adopted and core:
            adopted=1;amended=1
        if adopted and core and control and cash>=1 and sum(stock.values())>=1:
            pay(1);consume(1);followup=1
            heldout=round(signal+noise(world,t,'heldout'),6);followpass=int(heldout>=.5)
        # Current reserve/renewal proxy: enough cash for a core cycle and either current stock
        # or a committed delivery by the next cycle. No claim of indefinite reproduction.
        due_next=sum(q for due,source,q in pending if due<=t+1)
        material=int(basic==3 and health>=2 and cash>=c_cost and sum(stock.values())+due_next>=3+m_cost)
        nonval=int(core==1)  # all core operations are non-remunerative in this fixture
        no_named=int(private_order==0 and taken['provider']==0)
        wider=int(no_named and up_order==0 and taken['upstream']==0 and stock['upstream']==0)
        assert cash==opening+transfer-spent and escrow==esc0-transfer and cash>=0 and escrow>=0
        assert sum(stock.values())==s0+delivered-used and min(stock.values())>=0
        assert warehouse==w0-local_order and warehouse>=0
        assert sum(q for _,_,q in pending)==p0+local_order-(delivered-private_order-up_order)
        assert basic==3 or not (core or tested or followup or repair or restoration)
        assert not (withdraw and t>=CUT and private_order)
        assert not (tested or followup) or control
        assert not core or route_a!=route_b
        rows.append(dict(zip(FACTORS,world))|dict(mode=mode,restore=restore,withdraw=withdraw,t=t,cash=cash,escrow=escrow,local_stock=stock['local'],provider_stock=stock['provider'],upstream_stock=stock['upstream'],warehouse=warehouse,pending=sum(q for _,_,q in pending),transfer=transfer,spent=spent,delivered=delivered,used=used,local_order=local_order,private_order=private_order,up_order=up_order,provider_consumed=taken['provider'],upstream_consumed=taken['upstream'],basic=basic,health=health,repair=repair,record=record,power=power,recognise=recognise,collective=collective,detected=detected,selected=selected,control=control,restoration=restoration,core=core,route_a=route_a,route_b=route_b,tested=tested,channel_a=a,channel_b=b,passed=passed,validated=validated,amended=amended,adopted=adopted,followup=followup,heldout=heldout,followpass=followpass,material=material,nonval=nonval,no_named=no_named,wider=wider))
    return rows

def summary(rows,ref):
    flags=[]; wide=[]
    for r,q in zip(rows,ref):
        sci=int(r['core']==1 and r['core']>=.95*q['core'])
        r['science']=sci
        r['local']=int(r['withdraw'] and r['t']>=CUT and sci and r['material'] and r['control'] and r['nonval'] and r['no_named'])
        r['wide']=int(r['local'] and r['wider'])
        if r['t']>=CUT:flags.append(r['local']);wide.append(r['wide'])
    windows=[i for i in range(len(flags)-WINDOW+1) if all(flags[i:i+WINDOW])]
    entry=windows[0] if windows else None
    lapse=int(entry is not None and not all(flags[entry:]))
    endpoint=int(all(flags[-WINDOW:]))
    deficits=[i for i,r in enumerate(rows) if r['basic']<3]
    recovery=int(bool(deficits) and any(r['basic']==3 for r in rows[deficits[0]+1:]))
    # recovery at endpoint is not unbroken retention; later relapses are still visible.
    return {k:rows[0][k] for k in FACTORS+('mode','restore','withdraw')}|dict(ever_window=int(bool(windows)),endpoint=endpoint,wide_endpoint=int(all(wide[-WINDOW:])),all_post=int(all(flags)),lapse=lapse,recovered_endpoint=int(lapse and endpoint),uninterrupted_endpoint=int(endpoint and not lapse),first_window_end='' if entry is None else CUT+entry+WINDOW-1,deficit=int(bool(deficits)),deficit_cycles=len(deficits),provision_recovery=recovery,provision_endpoint=int(rows[-1]['basic']==3),control_lapse=int(any(not r['control'] for r in rows[RESET:])),control_recovery=int(any(not r['control'] for r in rows[RESET:]) and rows[-1]['control']==1),record_loss=int(any(not r['record'] for r in rows[RESET:])),restored=sum(r['restoration'] for r in rows),core_cycles=sum(r['core'] for r in rows),validated=int(any(r['passed'] for r in rows)),amended=sum(r['amended'] for r in rows),followpass=sum(r['followpass'] for r in rows))

def write(name,rows):
    with open(name,'w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)

def main():
    periods=[];summaries=[]
    for world in itertools.product((0,1),(0,1),(1,3),(0,1),(1,3),(0,1),(0,1)):
        baseline=None; withdrawn_baseline=None
        for mode,restore in MODES:
            ref=run(world,mode,restore,0);path=run(world,mode,restore,1)
            # Exact matching before provider withdrawal; successor event has no earlier effect.
            assert all({k:v for k,v in a.items() if k!='withdraw'}=={k:v for k,v in b.items() if k!='withdraw'} for a,b in zip(ref[:CUT],path[:CUT]))
            if baseline is None:
                baseline=[dict(r) for r in ref];withdrawn_baseline=[dict(r) for r in path]
            else:
                assert all({k:v for k,v in a.items() if k not in ('mode','restore')}=={k:v for k,v in b.items() if k not in ('mode','restore')} for a,b in zip(ref[:RESET],baseline[:RESET]))
                assert all({k:v for k,v in a.items() if k not in ('mode','restore')}=={k:v for k,v in b.items() if k not in ('mode','restore')} for a,b in zip(path[:RESET],withdrawn_baseline[:RESET]))
            for r in (ref,path):
                summaries.append(summary(r,ref));periods.extend(r)
    assert len(periods)==21504 and len(summaries)==1792
    assert all(s['endpoint']==s['uninterrupted_endpoint']+s['recovered_endpoint'] for s in summaries)
    assert all(not r['local'] or r['control'] and r['basic']==3 for r in periods)
    write('rsrs_successor_periods.csv',periods);write('rsrs_successor_windows.csv',summaries)
    keys=('ever_window','endpoint','wide_endpoint','all_post','lapse','recovered_endpoint','uninterrupted_endpoint','deficit','provision_recovery','control_lapse','control_recovery','record_loss','restored','core_cycles','validated','amended','followpass')
    print('mode,restore,n,'+','.join(keys))
    for mode,restore in MODES:
        a=[s for s in summaries if s['withdraw'] and s['mode']==mode and s['restore']==restore]
        print(','.join(map(str,[mode,restore,len(a)]+[sum(s[k] for s in a) for k in keys])))
    print('PASS',len(periods),len(summaries))
if __name__=='__main__':main()
