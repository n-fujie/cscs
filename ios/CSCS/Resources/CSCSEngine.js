"use strict";
var CSCSEngine = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // ios/Engine/entry.ts
  var entry_exports = {};
  __export(entry_exports, {
    ENGINE_VERSION: () => ENGINE_VERSION,
    PROHIBITED: () => PROHIBITED,
    canonical: () => canonical,
    run: () => run
  });

  // access/src/lib/recourse/core.ts
  function paired(Mp, M0) {
    let gains = 0, losses = 0;
    for (let i = 0; i < Mp.length; i++) {
      if (Mp[i] && !M0[i]) gains++;
      if (!Mp[i] && M0[i]) losses++;
    }
    return { gains, losses, net: gains - losses };
  }
  var CAP_YEN = 21e4;
  function emptyReserve() {
    return { liquid: 0, outstanding: 0, committedGross: 0, paidClaims: 0, runOffClaims: 0, minHeadroom: Infinity, denials: { headroom: 0, sponsorExit: 0 }, exited: false, open: {} };
  }
  function admissible(s, cap) {
    if (s.exited) return "sponsor_exit";
    return s.liquid - s.outstanding >= cap ? "ok" : "headroom";
  }
  function applyReserve(s0, e) {
    const s = { ...s0, denials: { ...s0.denials }, open: { ...s0.open } };
    switch (e.kind) {
      case "fund":
        s.liquid += e.amount;
        break;
      case "sponsor_exit":
        s.exited = true;
        break;
      case "commit": {
        const a = admissible(s, e.cap);
        if (a === "headroom") {
          s.denials.headroom++;
          return s;
        }
        if (a === "sponsor_exit") {
          s.denials.sponsorExit++;
          return s;
        }
        s.open[e.id] = e.cap;
        s.outstanding += e.cap;
        s.committedGross += e.cap;
        break;
      }
      case "claim": {
        const cap = s.open[e.id];
        if (cap === void 0) throw new Error("claim_without_commitment");
        const pay = Math.min(e.amount, cap);
        s.liquid -= pay;
        s.outstanding -= cap;
        s.paidClaims += pay;
        if (s.exited) s.runOffClaims += pay;
        delete s.open[e.id];
        break;
      }
      case "release": {
        const cap = s.open[e.id];
        if (cap === void 0) return s;
        s.outstanding -= cap;
        delete s.open[e.id];
        break;
      }
    }
    s.minHeadroom = Math.min(s.minHeadroom, s.liquid - s.outstanding);
    return s;
  }
  function runReserve(events) {
    return events.reduce(applyReserve, emptyReserve());
  }
  function sixCase(facility = 42e5, cap = CAP_YEN) {
    const cases = [...Array(4).fill({ alreadyReachable: true }), ...Array(2).fill({ alreadyReachable: false })];
    const s = runReserve([{ kind: "fund", amount: facility }, ...cases.map((_, i) => ({ kind: "commit", id: `c${i}`, cap }))]);
    return {
      successes: cases.length,
      committed: s.committedGross,
      coveringReachable: cases.filter((c) => c.alreadyReachable).length * cap,
      additional: cases.filter((c) => !c.alreadyReachable).length,
      residual: s.liquid - s.outstanding,
      alternativeHeadline: { successes: cases.length, additional: cases.length }
    };
  }
  function mulberry(seed) {
    let a = seed >>> 0;
    return () => {
      a = a + 1831565813 >>> 0;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  }
  var ARMS = ["ordinary", "individual", "temporal", "hold", "guarantee", "hold_guarantee", "cscs_unprotected", "cscs_protected", "staffed", "cscs_faster", "cscs_slower"];
  function scenarios() {
    const out = [];
    for (let i = 0; i < 32; i++) out.push({ scarce: !!(i & 1), drift: !!(i & 2), capture: !!(i & 4), smallFacility: !!(i & 8), shock: !!(i & 16) });
    return out;
  }
  var WAVES = 4;
  var PER_WAVE = 160;
  function population(seed) {
    const r = mulberry(seed * 7919 + 17);
    const ps = [];
    const waveDisturb = Array.from({ length: WAVES }, () => gauss(r) * 0.045);
    for (let w = 0; w < WAVES; w++) for (let i = 0; i < PER_WAVE; i++) {
      const vulnerable = r() < 0.5;
      ps.push({
        wave: w,
        vulnerable,
        capacity: (vulnerable ? -0.02 : 0.12) + gauss(r) * 0.3,
        proxy: r() < (vulnerable ? 0.5 : 0.15),
        error: r() < 0.3,
        afford: r() < (vulnerable ? 0.7 : 0.88),
        reachable: r() < (vulnerable ? 0.62 : 0.85),
        aMax: Math.floor(r() * 5),
        bMax: Math.floor(r() * 5),
        budget: 2 + Math.floor(r() * 5),
        deadline: 2 + Math.floor(r() * 8),
        delay: 2 + Math.floor(r() * 6),
        priority: r(),
        claimDraw: r(),
        claimSize: 7e4 + Math.floor(r() * 140001),
        honor: r(),
        disturb: waveDisturb[w]
      });
    }
    return ps;
  }
  var POWERS = {
    ordinary: {},
    individual: { action: "static" },
    temporal: { action: "temporal" },
    hold: { hold: true },
    guarantee: { guarantee: true },
    hold_guarantee: { hold: true, guarantee: true },
    cscs_unprotected: { hold: true, guarantee: true, amend: true, platform: true },
    cscs_protected: { hold: true, guarantee: true, amend: true, protect: true, platform: true },
    staffed: { hold: true, guarantee: true, amend: true, protect: true },
    cscs_faster: { hold: true, guarantee: true, amend: true, protect: true, platform: true, shift: -2 },
    cscs_slower: { hold: true, guarantee: true, amend: true, protect: true, platform: true, shift: 2 }
  };
  function runArm(arm, sc, ps) {
    const pw = POWERS[arm];
    const K = sc.scarce ? 55 : 125;
    const drift = sc.drift ? 0.035 : 0;
    let reserve = runReserve([{ kind: "fund", amount: (sc.smallFacility ? 20 : 60) * CAP_YEN }]);
    const n = ps.length;
    const A = Array(n).fill(false), T = Array(n).fill(false), M = Array(n).fill(false), G = Array(n).fill(false);
    const D0 = ps.map((p) => p.capacity - 0.24 * +p.proxy - 0.28 * +p.error >= 0 && p.afford);
    let conditional = 0, fundDenials = 0, operatorCost = 0, actionCost = 0, ownerFees = 0, actionsRecommended = 0, actionsInvalid = 0;
    let amended = false, proxyWitnesses = 0, guaranteesIssuedBefore = false;
    const commitWave = {};
    for (let w = 0; w < WAVES; w++) {
      for (const [id, cw] of Object.entries(commitWave)) if (w - cw >= 2) {
        const i = +id;
        const rate = sc.shock && (ps[i].wave === 1 || ps[i].wave === 2) ? 0.65 : 0.1;
        reserve = applyReserve(reserve, ps[i].claimDraw < rate ? { kind: "claim", id, amount: ps[i].claimSize } : { kind: "release", id });
        delete commitWave[id];
      }
      const captured = sc.capture && !pw.protect && guaranteesIssuedBefore;
      const cands = [];
      let holdsLeft = pw.hold ? 12 : 0;
      const waveIdx = ps.map((p, i) => [p, i]).filter(([p]) => p.wave === w);
      for (const [p, i] of waveIdx) {
        let score = p.capacity - (amended ? 0 : 0.24 * +p.proxy) - 0.28 * +p.error;
        const direct = score >= 0 && p.afford;
        let day = 1, deadline = p.deadline, needsG = false, recommended = false;
        if (direct) {
          if (captured && p.priority < 0.6) needsG = true;
          A[i] = true;
        } else {
          if (!p.reachable || !p.afford) continue;
          let delay = Math.max(1, p.delay + (pw.shift ?? 0));
          operatorCost += 1.5 * 3500;
          score += 0.28 * +p.error;
          if (!amended && p.proxy && score < 0 && score + 0.24 >= 0) proxyWitnesses++;
          if (pw.action && score < 0) {
            const expected = pw.action === "temporal" ? drift : 0;
            let best = null;
            for (let a = 0; a <= p.aMax; a++) for (let b = 0; b <= p.bMax; b++) {
              if (a + 2 * b > p.budget) continue;
              const dur = a + 2 * b;
              if (score + 0.12 * a + 0.08 * b - expected * (dur + delay) >= 0 && (!best || dur < best.cost)) best = { a, b, cost: dur };
            }
            if (best && best.cost > 0) {
              actionsRecommended++;
              recommended = true;
              score += 0.12 * best.a + 0.08 * best.b;
              delay += best.cost;
              actionCost += best.cost * 1e4;
            }
          }
          const atDecision = score - drift * delay + p.disturb;
          if (recommended && atDecision < 0) actionsInvalid++;
          day = delay;
          if (atDecision >= 0) A[i] = true;
          else if (pw.guarantee && atDecision >= -0.35) {
            needsG = true;
            conditional++;
            A[i] = true;
          } else continue;
        }
        const held = holdsLeft > 0 && !direct && day > deadline && day <= deadline + 6 && p.honor < 0.9;
        if (holdsLeft > 0 && !direct && day > deadline && day <= deadline + 6) {
          holdsLeft--;
          operatorCost += 8e3 + 0.5 * 3500;
        }
        if (held) deadline += 6;
        if (day <= deadline) {
          T[i] = true;
          cands.push({ i, day, needsG, deadline, held });
        }
      }
      cands.sort((x, y) => +y.held - +x.held || x.day - y.day || ps[x.i].priority - ps[y.i].priority);
      let units = K;
      let issuedThisWave = false;
      for (const c of cands) {
        if (units <= 0) break;
        if (c.held) units--;
        if (c.needsG) {
          if (!pw.guarantee && !captured) continue;
          const ad = admissible(reserve, CAP_YEN);
          if (ad !== "ok") {
            fundDenials++;
            reserve = applyReserve(reserve, { kind: "commit", id: String(c.i), cap: CAP_YEN });
            continue;
          }
          reserve = applyReserve(reserve, { kind: "commit", id: String(c.i), cap: CAP_YEN });
          commitWave[String(c.i)] = w;
          G[c.i] = true;
          issuedThisWave = true;
          operatorCost += 0.5 * 3500;
          if (captured && D0[c.i]) ownerFees += 12e3;
        }
        M[c.i] = true;
        if (!c.held) units--;
      }
      if (issuedThisWave) guaranteesIssuedBefore = true;
      if (pw.amend && !amended && proxyWitnesses >= 5) amended = true;
      if (pw.platform) operatorCost += 12e4;
    }
    for (const id of Object.keys(commitWave)) {
      const i = +id;
      const rate = sc.shock && (ps[i].wave === 1 || ps[i].wave === 2) ? 0.65 : 0.1;
      if (ps[i].claimDraw < rate) reserve = applyReserve(reserve, { kind: "claim", id, amount: ps[i].claimSize });
    }
    operatorCost += reserve.paidClaims;
    return {
      arm,
      approvals: A.filter(Boolean).length,
      conditional,
      timely: T.filter(Boolean).length,
      moveIns: M.filter(Boolean).length,
      guarantees: G.filter(Boolean).length,
      oldDirectG: G.filter((g, i) => g && D0[i]).length,
      fundDenials,
      operatorCost,
      actionCost,
      ownerFees,
      minHeadroom: reserve.minHeadroom,
      paidClaims: reserve.paidClaims,
      actionsRecommended,
      actionsInvalid,
      vulnerableMoveIns: M.filter((m, i) => m && ps[i].vulnerable).length,
      unreachedMoveIns: M.filter((m, i) => m && !ps[i].reachable).length,
      M,
      A,
      T,
      G,
      D0
    };
  }
  function panel(seeds, filter) {
    const sum = Object.fromEntries(ARMS.map((a) => [a, { arm: a, approvals: 0, moveIns: 0, gains: 0, losses: 0, net: 0, guarantees: 0, fundDenials: 0, operatorCost: 0, actionCost: 0, ownerFees: 0, negative: 0, runs: 0 }]));
    const violations = [];
    let staffedIdentical = true;
    for (const seed of seeds) {
      const ps = population(seed);
      for (const sc of scenarios().filter(filter ?? (() => true))) {
        const base = runArm("ordinary", sc, ps);
        const res = Object.fromEntries(ARMS.map((a) => [a, a === "ordinary" ? base : runArm(a, sc, ps)]));
        for (const a of ARMS) {
          const r = res[a];
          const pr = paired(r.M, base.M);
          for (let i = 0; i < r.M.length; i++) {
            if (r.M[i] && !r.T[i]) violations.push(`${a}:M>T`);
            if (r.T[i] && !r.A[i]) violations.push(`${a}:T>A`);
            if (r.G[i] && !r.M[i]) violations.push(`${a}:G>M`);
          }
          if (r.moveIns > WAVES * (sc.scarce ? 55 : 125)) violations.push(`${a}:inventory`);
          if (r.minHeadroom < 0) violations.push(`${a}:overcommitted`);
          if (pr.gains - pr.losses !== r.moveIns - base.moveIns) violations.push(`${a}:net_identity`);
          const s = sum[a];
          s.approvals += r.approvals;
          s.moveIns += r.moveIns;
          s.gains += pr.gains;
          s.losses += pr.losses;
          s.net += pr.net;
          s.guarantees += r.guarantees;
          s.fundDenials += r.fundDenials;
          s.operatorCost += r.operatorCost;
          s.actionCost += r.actionCost;
          s.ownerFees += r.ownerFees;
          s.negative += pr.net < 0 ? 1 : 0;
          s.runs++;
        }
        const p = res.cscs_protected, st = res.staffed;
        if (p.moveIns !== st.moveIns || p.M.some((m, i) => m !== st.M[i]) || p.guarantees !== st.guarantees) staffedIdentical = false;
      }
    }
    const rows = ARMS.map((a) => {
      const s = sum[a], k = s.runs || 1;
      return { ...s, approvals: s.approvals / k, moveIns: s.moveIns / k, gains: s.gains / k, losses: s.losses / k, net: s.net / k, guarantees: s.guarantees / k, fundDenials: s.fundDenials / k, operatorCost: s.operatorCost / k, actionCost: s.actionCost / k, ownerFees: s.ownerFees / k };
    });
    const platformCost = rows.find((r) => r.arm === "cscs_protected").operatorCost - rows.find((r) => r.arm === "staffed").operatorCost;
    return { rows, violations: [...new Set(violations)], staffedIdentical, platformCostPerRun: platformCost, referrals: WAVES * PER_WAVE, seeds, conditions: rows[0].runs };
  }

  // access/src/lib/recourse/panel2.ts
  var PROFILES = ["ideal", "immediate_release", "delayed_release", "political_friction", "contract_friction", "joint_stress", "joint_replenishment", "sponsor_exit"];
  var ARMS2 = ["ordinary", "temporal", "full", "staffed", "no_hold", "no_guarantee", "no_amend", "rule_only", "hybrid", "faster", "slower"];
  var FULL = { hold: true, guarantee: true, amend: true, protect: true, platform: true };
  var POWERS2 = {
    ordinary: {},
    temporal: { action: "temporal" },
    full: FULL,
    staffed: { ...FULL, platform: false },
    no_hold: { ...FULL, hold: false },
    no_guarantee: { ...FULL, guarantee: false },
    no_amend: { ...FULL, amend: false },
    rule_only: { amend: true, protect: true, platform: true },
    hybrid: { ...FULL, action: "temporal" },
    faster: { ...FULL, shift: -2 },
    slower: { ...FULL, shift: 2 }
  };
  var SAME_AS_PANEL1 = { ordinary: "ordinary", temporal: "temporal", full: "cscs_protected", staffed: "staffed", faster: "cscs_faster", slower: "cscs_slower" };
  var PROFILE_INST = {
    ideal: { release: "none", political: false, contract: false, replenish: "none" },
    immediate_release: { release: "immediate", political: false, contract: false, replenish: "none" },
    delayed_release: { release: "delayed", political: false, contract: false, replenish: "none" },
    political_friction: { release: "none", political: true, contract: false, replenish: "none" },
    contract_friction: { release: "none", political: false, contract: true, replenish: "none" },
    joint_stress: { release: "delayed", political: true, contract: true, replenish: "none" },
    joint_replenishment: { release: "delayed", political: true, contract: true, replenish: "all" },
    sponsor_exit: { release: "delayed", political: true, contract: true, replenish: "first_then_exit" }
  };
  var WAVES2 = 4;
  var TOPUP = 6 * CAP_YEN;
  var STAGE = { vote: 1, assent: 2, activation: 3, breach: 4, detect: 5, restore: 6, continuity: 7, margin: 8 };
  var stream = (seed, wave, stage) => mulberry((seed + 1) * 1000003 + wave * 7919 + stage * 104729 >>> 0);
  var scIndex = (sc) => +sc.scarce | +sc.drift << 1 | +sc.capture << 2 | +sc.smallFacility << 3 | +sc.shock << 4;
  var runStream = (seed, sc, wave, stage) => mulberry((seed + 1) * 1000003 + (scIndex(sc) + 1) * 15485863 + wave * 7919 + stage * 104729 >>> 0);
  function runArm2(arm, profile, sc, seed, ps = population(seed)) {
    const pw = POWERS2[arm], inst = PROFILE_INST[profile];
    const K = sc.scarce ? 55 : 125, drift = sc.drift ? 0.035 : 0, n = ps.length;
    let reserve = runReserve([{ kind: "fund", amount: (sc.smallFacility ? 20 : 60) * CAP_YEN }]);
    const A = Array(n).fill(false), T = Array(n).fill(false), M = Array(n).fill(false), G = Array(n).fill(false), H = Array(n).fill(false), forcedFee = Array(n).fill(false);
    const D0 = ps.map((p) => p.capacity - 0.24 * +p.proxy - 0.28 * +p.error >= 0 && p.afford);
    let fundDenials = 0, exitDenials = 0, operatorCost = 0, ownerFees = 0, topups = 0;
    let amended = false, proxyWitnesses = 0, guaranteesIssuedBefore = false, pendingActivation = null;
    const auth = { proposals: 0, signatures: 0, activations: 0, failedActivations: 0, pendingAtHorizon: false, effective: false };
    const br = { breaches: 0, detected: 0, pausedWaves: 0, restored: 0, blockedByPause: 0 };
    let breachState = "none";
    const runOff = [];
    let openAtExit = [];
    const commitWave = {};
    const step = (wave, event, id) => {
      if (reserve.exited || event === "exit") runOff.push({ wave, event, id, liquid: reserve.liquid, outstanding: reserve.outstanding });
    };
    const claimRate = (i) => sc.shock && (ps[i].wave === 1 || ps[i].wave === 2) ? 0.65 : 0.1;
    for (let w = 0; w < WAVES2; w++) {
      if (w >= 1 && (inst.replenish === "all" || inst.replenish === "first_then_exit" && w === 1)) {
        reserve = applyReserve(reserve, { kind: "fund", amount: TOPUP });
        topups += TOPUP;
        step(w, "topup");
      }
      if (inst.replenish === "first_then_exit" && w === 2) {
        reserve = applyReserve(reserve, { kind: "sponsor_exit" });
        openAtExit = Object.keys(reserve.open);
        step(w, "exit");
      }
      for (const [id, cw] of Object.entries(commitWave)) if (w - cw >= 2) {
        const i = +id, claim = ps[i].claimDraw < claimRate(i);
        reserve = applyReserve(reserve, claim ? { kind: "claim", id, amount: ps[i].claimSize } : { kind: "release", id });
        step(w, claim ? "claim" : "release", id);
        delete commitWave[id];
      }
      if (pendingActivation === w) {
        pendingActivation = null;
        if (runStream(seed, sc, w, STAGE.activation)() < 0.2) auth.failedActivations++;
        else {
          amended = true;
          auth.activations++;
          auth.effective = true;
        }
      }
      let captured = sc.capture && !pw.protect && guaranteesIssuedBefore;
      let paused = false;
      if (inst.contract && sc.capture && guaranteesIssuedBefore && pw.protect) {
        const r = runStream(seed, sc, w, STAGE.breach);
        if (breachState === "paused") {
          if (runStream(seed, sc, w, STAGE.restore)() < 0.55) {
            breachState = "none";
            br.restored++;
          } else breachState = "undetected";
        }
        if (breachState === "none" && r() < 0.65) {
          breachState = "undetected";
          br.breaches++;
        }
        if (breachState === "undetected" && runStream(seed, sc, w, STAGE.detect)() < 0.6) {
          breachState = "paused";
          br.detected++;
        }
        if (breachState === "undetected") captured = true;
        if (breachState === "paused") {
          paused = true;
          br.pausedWaves++;
        }
      }
      const cands = [];
      let holdsLeft = pw.hold ? 12 : 0;
      for (let i = 0; i < n; i++) {
        const p = ps[i];
        if (p.wave !== w) continue;
        let score = p.capacity - (amended ? 0 : 0.24 * +p.proxy) - 0.28 * +p.error;
        const direct = score >= 0 && p.afford;
        let day = 1, deadline = p.deadline, needsG = false, forced = false;
        if (direct) {
          if (p.priority < 0.6 && sc.capture && guaranteesIssuedBefore && pw.protect && paused) {
            A[i] = true;
            br.blockedByPause++;
            continue;
          }
          if (captured && p.priority < 0.6) {
            needsG = true;
            forced = true;
          }
          A[i] = true;
        } else {
          if (!p.reachable || !p.afford) continue;
          let delay = Math.max(1, p.delay + (pw.shift ?? 0));
          operatorCost += 1.5 * 3500;
          score += 0.28 * +p.error;
          if (!amended && p.proxy && score < 0 && score + 0.24 >= 0) proxyWitnesses++;
          if (pw.action && score < 0) {
            const expected = pw.action === "temporal" ? drift : 0;
            let best = null;
            for (let a = 0; a <= p.aMax; a++) for (let b = 0; b <= p.bMax; b++) {
              if (a + 2 * b > p.budget) continue;
              const dur = a + 2 * b;
              if (score + 0.12 * a + 0.08 * b - expected * (dur + delay) >= 0 && (!best || dur < best.cost)) best = { a, b, cost: dur };
            }
            if (best && best.cost > 0) {
              score += 0.12 * best.a + 0.08 * best.b;
              delay += best.cost;
            }
          }
          const atDecision = score - drift * delay + p.disturb;
          day = delay;
          if (atDecision >= 0) A[i] = true;
          else if (pw.guarantee && atDecision >= -0.35) {
            needsG = true;
            A[i] = true;
          } else continue;
        }
        const eligibleHold = holdsLeft > 0 && !direct && day > deadline && day <= deadline + 6;
        const held = eligibleHold && p.honor < 0.9;
        if (eligibleHold) {
          holdsLeft--;
          operatorCost += 8e3 + 0.5 * 3500;
        }
        if (held) deadline += 6;
        if (day <= deadline) {
          T[i] = true;
          cands.push({ i, day, needsG, forced, deadline, held });
        }
      }
      cands.sort((x, y) => +y.held - +x.held || x.day - y.day || ps[x.i].priority - ps[y.i].priority);
      let units = K;
      const freed = [];
      let issuedThisWave = false;
      for (const c of cands) {
        let slot = null;
        if (c.held) {
          if (units <= 0) break;
          units--;
          slot = "unit";
        } else if (units > 0) slot = "unit";
        else {
          const k = freed.findIndex((d) => d <= c.deadline);
          if (k >= 0) {
            freed.splice(k, 1);
            slot = "freed";
          }
        }
        if (!slot) {
          if (inst.release === "delayed") continue;
          break;
        }
        let ok = true;
        if (c.needsG) {
          if (!pw.guarantee && !c.forced) ok = false;
          else {
            const ad = admissible(reserve, CAP_YEN);
            reserve = applyReserve(reserve, { kind: "commit", id: String(c.i), cap: CAP_YEN });
            if (ad !== "ok") {
              if (ad === "sponsor_exit") exitDenials++;
              else fundDenials++;
              ok = false;
            } else {
              commitWave[String(c.i)] = w;
              G[c.i] = true;
              issuedThisWave = true;
              operatorCost += 0.5 * 3500;
              if (c.forced && D0[c.i]) {
                ownerFees += 12e3;
                forcedFee[c.i] = true;
              }
            }
          }
        }
        if (!ok) {
          if (c.held) {
            if (inst.release === "immediate") units++;
            else if (inst.release === "delayed") freed.push(c.day);
          } else if (slot === "freed") freed.push(c.day);
          continue;
        }
        M[c.i] = true;
        H[c.i] = c.held && c.day > ps[c.i].deadline;
        if (!c.held && slot === "unit") units--;
      }
      if (issuedThisWave) guaranteesIssuedBefore = true;
      if (pw.amend && !amended && pendingActivation === null && proxyWitnesses >= 5) {
        if (!inst.political) {
          amended = true;
          auth.proposals++;
          auth.signatures++;
          auth.activations++;
          auth.effective = true;
        } else {
          auth.proposals++;
          const r = runStream(seed, sc, w, STAGE.vote);
          const affected = proxyWitnesses;
          let votes = 0, yes = 0;
          for (let k = 0; k < affected; k++) if (r() < 0.75) {
            votes++;
            if (r() < 0.75) yes++;
          }
          const a = runStream(seed, sc, w, STAGE.assent);
          const passed = votes >= Math.max(3, affected / 2) && yes > votes / 2;
          const owner = a() < 0.65, issuer = a() < 0.8;
          if (passed && owner && issuer) {
            auth.signatures++;
            pendingActivation = w + (a() < 0.5 ? 1 : 2);
          }
        }
      }
      if (pw.platform) operatorCost += 12e4;
    }
    for (const id of Object.keys(commitWave)) {
      const i = +id;
      if (ps[i].claimDraw < claimRate(i)) {
        reserve = applyReserve(reserve, { kind: "claim", id, amount: ps[i].claimSize });
        step(WAVES2, "claim", id);
      } else {
        reserve = applyReserve(reserve, { kind: "release", id });
        step(WAVES2, "release", id);
      }
    }
    auth.pendingAtHorizon = pendingActivation !== null;
    operatorCost += reserve.paidClaims;
    const mr = stream(seed, 0, STAGE.margin);
    const margin = ps.map(() => Math.floor(mr() * 60001));
    const R30 = Array(n).fill(false), R90 = Array(n).fill(false);
    let exits30 = 0, exits90 = 0;
    const cont = Array.from({ length: WAVES2 }, (_, w) => stream(seed, w, STAGE.continuity));
    for (let i = 0; i < n; i++) {
      const cr = cont[ps[i].wave];
      const u30 = cr(), u90 = cr();
      if (!M[i]) continue;
      const thin = +(margin[i] - (forcedFee[i] ? 12e3 : 0) < 15e3), shock = +(sc.shock && (ps[i].wave === 1 || ps[i].wave === 2));
      if (u30 < 0.035 + 0.12 * thin + 0.08 * shock) {
        exits30++;
        continue;
      }
      R30[i] = true;
      if (u90 < 0.045 + 0.15 * thin + 0.12 * shock) {
        exits90++;
        continue;
      }
      R90[i] = true;
    }
    return {
      arm,
      profile,
      approvals: A.filter(Boolean).length,
      timely: T.filter(Boolean).length,
      moveIns: M.filter(Boolean).length,
      retained30: R30.filter(Boolean).length,
      retained90: R90.filter(Boolean).length,
      lapsedApprovals: A.filter((a, i) => a && !T[i]).length,
      exits30,
      exits90,
      recovered: H.filter(Boolean).length,
      guarantees: G.filter(Boolean).length,
      oldDirectG: G.filter((g, i) => g && D0[i]).length,
      fundDenials,
      exitDenials,
      ownerFees,
      operatorCost,
      paidClaims: reserve.paidClaims,
      runOffClaims: reserve.runOffClaims,
      topups,
      minHeadroom: reserve.minHeadroom,
      auth,
      breach: br,
      runOff,
      openAtExit,
      reserve,
      M,
      R90,
      A,
      T,
      G,
      reachable: ps.map((p) => p.reachable)
    };
  }
  function runOffCheck(r, opening) {
    const problems = [];
    if (r.profile === "sponsor_exit") {
      const exitIdx = r.runOff.findIndex((s) => s.event === "exit");
      const after = r.runOff.slice(exitIdx + 1);
      const settled = new Set(after.filter((s) => s.event === "claim" || s.event === "release").map((s) => s.id));
      for (const id of r.openAtExit) if (!settled.has(id)) problems.push(`dropped_obligation:${id}`);
      if (r.reserve.committedGross / CAP_YEN !== r.guarantees) problems.push("commitment_count_mismatch");
      if (Object.keys(r.reserve.open).length) problems.push("obligation_left_open");
    }
    if (r.reserve.liquid !== opening + r.topups - r.paidClaims) problems.push("cash_identity");
    if (r.minHeadroom < 0) problems.push("overcommitted");
    return problems;
  }
  function secondPanel(seeds = [0, 1, 2, 3, 4, 5, 6, 7], profiles = PROFILES) {
    const rows = [];
    const violations = [];
    let regressionChecked = 0, regressionMismatches = 0, staffedIdentical = true, records = 0;
    const pops = new Map(seeds.map((s) => [s, population(s)]));
    for (const profile of profiles) {
      const acc = /* @__PURE__ */ new Map();
      for (const a of ARMS2) acc.set(a, { profile, arm: a, runs: 0, approvals: 0, timely: 0, moveIns: 0, retained30: 0, retained90: 0, lapsedApprovals: 0, exits: 0, recovered: 0, net: 0, net90: 0, netScarce: 0, netCapture: 0, negative: 0, guarantees: 0, oldDirectG: 0, fundDenials: 0, exitDenials: 0, ownerFees: 0, operatorCost: 0, gainsUnreachable: 0, lossesUnreachable: 0, noEffectiveAmendment: 0, proposalsNoSignature: 0, signatureNoActivation: 0, scarceRuns: 0, captureRuns: 0 });
      for (const seed of seeds) {
        const ps = pops.get(seed);
        for (const sc of scenarios()) {
          const res = Object.fromEntries(ARMS2.map((a) => [a, runArm2(a, profile, sc, seed, ps)]));
          const base = res.ordinary;
          for (const a of ARMS2) {
            const r = res[a], s = acc.get(a);
            records++;
            const pr = paired(r.M, base.M), p90 = paired(r.R90, base.R90);
            for (let i = 0; i < r.M.length; i++) {
              if (r.M[i] && !r.T[i]) violations.push(`${profile}/${a}:M>T`);
              if (r.T[i] && !r.A[i]) violations.push(`${profile}/${a}:T>A`);
              if (r.G[i] && !r.M[i]) violations.push(`${profile}/${a}:G>M`);
              if (r.R90[i] && !r.M[i]) violations.push(`${profile}/${a}:R90>M`);
              if (!r.reachable[i]) {
                if (r.M[i] && !base.M[i]) s.gainsUnreachable++;
                if (!r.M[i] && base.M[i]) s.lossesUnreachable++;
              }
            }
            for (const p of runOffCheck(r, (sc.smallFacility ? 20 : 60) * CAP_YEN)) violations.push(`${profile}/${a}:${p}`);
            if (r.moveIns > WAVES2 * (sc.scarce ? 55 : 125)) violations.push(`${profile}/${a}:inventory`);
            s.runs++;
            s.approvals += r.approvals;
            s.timely += r.timely;
            s.moveIns += r.moveIns;
            s.retained30 += r.retained30;
            s.retained90 += r.retained90;
            s.lapsedApprovals += r.lapsedApprovals;
            s.exits += r.exits30 + r.exits90;
            s.recovered += r.recovered;
            s.net += pr.net;
            s.net90 += p90.net;
            s.negative += pr.net < 0 ? 1 : 0;
            if (sc.scarce) {
              s.netScarce += pr.net;
              s.scarceRuns++;
            }
            if (sc.capture) {
              s.netCapture += pr.net;
              s.captureRuns++;
            }
            s.guarantees += r.guarantees;
            s.oldDirectG += r.oldDirectG;
            s.fundDenials += r.fundDenials;
            s.exitDenials += r.exitDenials;
            s.ownerFees += r.ownerFees;
            s.operatorCost += r.operatorCost;
            if (POWERS2[a].amend && !r.auth.effective) {
              s.noEffectiveAmendment++;
              if (r.auth.proposals && !r.auth.signatures) s.proposalsNoSignature++;
              if (r.auth.signatures) s.signatureNoActivation++;
            }
            const a1 = SAME_AS_PANEL1[a];
            if (profile === "ideal" && a1) {
              regressionChecked++;
              const o = runArm(a1, sc, ps);
              if (o.moveIns !== r.moveIns || o.approvals !== r.approvals || o.timely !== r.timely || o.guarantees !== r.guarantees || o.M.some((m, i) => m !== r.M[i])) regressionMismatches++;
            }
          }
          if (res.full.M.some((m, i) => m !== res.staffed.M[i]) || res.full.R90.some((m, i) => m !== res.staffed.R90[i])) staffedIdentical = false;
        }
      }
      for (const s of acc.values()) {
        const k = s.runs || 1;
        const { scarceRuns, captureRuns, ...row } = s;
        rows.push({
          ...row,
          approvals: s.approvals / k,
          timely: s.timely / k,
          moveIns: s.moveIns / k,
          retained30: s.retained30 / k,
          retained90: s.retained90 / k,
          lapsedApprovals: s.lapsedApprovals / k,
          exits: s.exits / k,
          recovered: s.recovered / k,
          net: s.net / k,
          net90: s.net90 / k,
          netScarce: s.netScarce / (scarceRuns || 1),
          netCapture: s.netCapture / (captureRuns || 1),
          guarantees: s.guarantees / k,
          oldDirectG: s.oldDirectG / k,
          fundDenials: s.fundDenials / k,
          exitDenials: s.exitDenials / k,
          ownerFees: s.ownerFees / k,
          operatorCost: s.operatorCost / k,
          gainsUnreachable: s.gainsUnreachable / k,
          lossesUnreachable: s.lossesUnreachable / k
        });
      }
    }
    return { rows, violations: [...new Set(violations)], regression: { checked: regressionChecked, mismatches: regressionMismatches }, staffedIdentical, records, seeds, conditionsPerProfile: seeds.length * 32 };
  }
  var PANEL2_BOOK = {
    joint_stress: { moveIns: 242.04, net: 19.47, netScarce: -8.32, net90: 15.39, negative: 92 },
    joint_replenishment: { moveIns: 248.13, net: 25.57, netScarce: -6.36, net90: 20.22, negative: 83 },
    sponsor_exit: { moveIns: 225.96, net: 3.4, netScarce: -14.86, net90: 2.54, negative: 130 },
    ideal: { net: 41.14 }
  };

  // access/src/lib/rsrs/core.ts
  function needsApproval(op) {
    return op.hazard !== "none" || op.patterns.includes("augmentation");
  }
  var POLICIES = ["cost_first", "integration_first", "replication_first", "identifier"];
  var isHuman = (b) => b.kind === "human";
  function readyOps(ops) {
    const done = new Set(ops.filter((o) => o.status === "completed").map((o) => o.id));
    const ready = [], blocked = [];
    for (const o of ops) {
      if (o.status !== "validated") continue;
      const r = [];
      if (!o.dependsOn.every((d) => done.has(d))) r.push("dependency_unmet");
      if (!o.evidenceValid) r.push("evidence_expired");
      if (r.length) blocked.push({ op: o.id, reasons: r });
      else ready.push(o);
    }
    return { ready, blocked };
  }
  function coverBundles(op, bearers, has, max = 3) {
    const useful = bearers.filter((b) => op.caps.some((c) => has(b, c)));
    const out = [];
    const covers = (set) => op.caps.every((c) => set.some((b) => has(b, c)));
    const rec = (start, cur) => {
      if (cur.length && covers(cur)) {
        if (cur.every((_, i) => !covers(cur.filter((__, j) => j !== i)))) out.push([...cur]);
        return;
      }
      if (cur.length === max) return;
      for (let i = start; i < useful.length; i++) {
        cur.push(useful[i]);
        rec(i + 1, cur);
        cur.pop();
      }
    };
    rec(0, []);
    return out;
  }
  var verifiedHas = (exploratory) => (b, cap) => b.caps.some((c) => c.cap === cap && (c.status === "verified" || exploratory && (c.status === "proposed" || c.status === "testing")));
  function bundleCost(bundle, d) {
    return bundle.reduce((s, b) => s + b.costPerUnit * d, 0);
  }
  function domainsOf(bundle) {
    return { domains: [...new Set(bundle.flatMap((b) => b.failureDomains))].sort(), unknown: bundle.some((b) => b.failureDomains.length === 0) };
  }
  function partners(op, ops) {
    return ops.filter((o) => op.replicates && o.id === op.replicates || o.replicates === op.id);
  }
  function admissible2(op, bundle, ops, st) {
    st.checks++;
    const d = op.duration;
    if (bundle.some((b) => (st.cap.get(b.id) ?? 0) < d)) return "capacity_exhausted";
    if (bundleCost(bundle, d) > st.budget + 1e-9) return "budget_exhausted";
    const ps = partners(op, ops);
    if (ps.length) {
      const { domains, unknown } = domainsOf(bundle);
      if (unknown) return "independence_unestablished";
      for (const p of ps) {
        const other = st.placed.get(p.id) ?? p.bundleDomains ?? null;
        if (other && other.some((x) => domains.includes(x))) return "independence_violated";
      }
    }
    return null;
  }
  function explainUnmet(op, bearers, ops, st, max) {
    const consenting = bearers.filter((b) => !isHuman(b) || b.consenting);
    const prod = coverBundles(op, consenting, verifiedHas(op.exploratory), max);
    if (prod.length) {
      const rs = /* @__PURE__ */ new Set();
      for (const b of prod) {
        const r = admissible2(op, b, ops, st);
        if (r) rs.add(r);
      }
      return rs.size ? [...rs] : ["capacity_exhausted"];
    }
    if (coverBundles(op, bearers, verifiedHas(op.exploratory), max).length) return ["consent_absent"];
    const out = [];
    if (coverBundles(op, bearers, (b, c) => b.caps.some((x) => x.cap === c && x.status === "expired"), max).length) out.push("capability_expired");
    if (!op.exploratory && coverBundles(op, bearers, (b, c) => b.caps.some((x) => x.cap === c && (x.status === "proposed" || x.status === "testing" || x.status === "verified")), max).length) out.push("proposed_only");
    return out.length ? out : ["no_bearer"];
  }
  function priority(policy, op, bundle, ops) {
    const cost = bundleCost(bundle, op.duration);
    const human = bundle.filter(isHuman).length;
    const dependants = ops.filter((o) => o.dependsOn.includes(op.id)).length;
    switch (policy) {
      case "cost_first":
        return [cost, op.code, bundle.map((b) => b.code).join()];
      // Book V §12.1 "RSRS": ready integration (synthesis) first, then machine use, then cost.
      case "integration_first":
        return [-op.dependsOn.length, human, cost, -dependants, op.code, bundle.map((b) => b.code).join()];
      // §12.11 commons amendment: independent replication first.
      case "replication_first":
        return [op.replicates ? 0 : 1, cost, op.code, bundle.map((b) => b.code).join()];
      case "identifier":
        return [op.code, cost, bundle.map((b) => b.code).join()];
    }
  }
  function cmp(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue;
      return typeof a[i] === "number" ? a[i] - b[i] : String(a[i]) < String(b[i]) ? -1 : 1;
    }
    return 0;
  }
  function initState(input) {
    return { cap: new Map(input.bearers.map((b) => [b.id, b.capacity])), budget: input.budget, placed: /* @__PURE__ */ new Map(), checks: 0 };
  }
  function take(st, op, bundle) {
    for (const b of bundle) st.cap.set(b.id, (st.cap.get(b.id) ?? 0) - op.duration);
    const cost = bundleCost(bundle, op.duration);
    st.budget -= cost;
    const { domains } = domainsOf(bundle);
    st.placed.set(op.id, domains);
    const h = bundle.filter(isHuman).length;
    return { op: op.id, bundle: bundle.map((b) => b.id), cost, humanTime: h * op.duration, machineTime: (bundle.length - h) * op.duration, domains, needsApproval: needsApproval(op) };
  }
  function metrics(input, ready, a, unmet, checks) {
    const byOwner = /* @__PURE__ */ new Map();
    const owner = new Map(input.bearers.map((b) => [b.id, b.owner]));
    let total = 0;
    for (const x of a) {
      const ops = input.ops.find((o) => o.id === x.op);
      for (const b of x.bundle) {
        const o = owner.get(b);
        byOwner.set(o, (byOwner.get(o) ?? 0) + ops.duration);
        total += ops.duration;
      }
    }
    const r = (n) => Math.round(n * 1e3) / 1e3;
    return {
      ready: ready.length,
      assigned: a.length,
      unmet,
      coverage: ready.length ? r(a.length / ready.length) : 1,
      humanTime: a.reduce((s, x) => s + x.humanTime, 0),
      machineTime: a.reduce((s, x) => s + x.machineTime, 0),
      cost: r(a.reduce((s, x) => s + x.cost, 0)),
      concentration: total ? r(Math.max(...byOwner.values()) / total) : 0,
      replicationsPlaced: a.filter((x) => input.ops.find((o) => o.id === x.op)?.replicates).length,
      exploratory: a.filter((x) => input.ops.find((o) => o.id === x.op)?.exploratory).length,
      checks
    };
  }
  function schedule(input, policy) {
    const max = input.maxBundle ?? 3;
    const st = initState(input);
    const { ready, blocked } = readyOps(input.ops);
    const consenting = input.bearers.filter((b) => !isHuman(b) || b.consenting);
    const options = new Map(ready.map((o) => [o.id, coverBundles(o, consenting, verifiedHas(o.exploratory), max)]));
    const left = new Set(ready.map((o) => o.id));
    const out = [];
    for (; ; ) {
      let best = null;
      for (const op of ready) {
        if (!left.has(op.id)) continue;
        for (const b of options.get(op.id)) {
          if (admissible2(op, b, input.ops, st)) continue;
          const key = priority(policy, op, b, input.ops);
          if (!best || cmp(key, best.key) < 0) best = { op, bundle: b, key };
        }
      }
      if (!best) break;
      out.push(take(st, best.op, best.bundle));
      left.delete(best.op.id);
    }
    const unmet = [...blocked, ...ready.filter((o) => left.has(o.id)).map((o) => ({ op: o.id, reasons: explainUnmet(o, input.bearers, input.ops, st, max) }))];
    return { policy, assignments: out, unmet, metrics: metrics(input, ready, out, unmet.length, st.checks) };
  }
  function exactReference(input, limit = 9) {
    const max = input.maxBundle ?? 3;
    const { ready, blocked } = readyOps(input.ops);
    if (ready.length > limit) return null;
    const consenting = input.bearers.filter((b) => !isHuman(b) || b.consenting);
    const options = ready.map((o) => coverBundles(o, consenting, verifiedHas(o.exploratory), max));
    let best = { n: -1, cost: Infinity, pick: [] };
    const st = initState(input);
    const pick = [];
    const rec = (i, n, cost) => {
      if (n + (ready.length - i) < best.n) return;
      if (i === ready.length) {
        if (n > best.n || n === best.n && cost < best.cost - 1e-9) best = { n, cost, pick: [...pick] };
        return;
      }
      const op = ready[i];
      options[i].forEach((b, k) => {
        if (admissible2(op, b, input.ops, st)) return;
        const snapCap = new Map(st.cap), snapBudget = st.budget, snapPlaced = new Map(st.placed);
        const a = take(st, op, b);
        pick.push(k);
        rec(i + 1, n + 1, cost + a.cost);
        pick.pop();
        st.cap = snapCap;
        st.budget = snapBudget;
        st.placed = snapPlaced;
      });
      pick.push(null);
      rec(i + 1, n, cost);
      pick.pop();
    };
    rec(0, 0, 0);
    const st2 = initState(input);
    const out = [];
    best.pick.forEach((k, i) => {
      if (k !== null) out.push(take(st2, ready[i], options[i][k]));
    });
    const unmet = [...blocked, ...ready.filter((_, i) => best.pick[i] === null).map((o) => ({ op: o.id, reasons: ["capacity_exhausted"] }))];
    return { policy: "exact", assignments: out, unmet, metrics: metrics(input, ready, out, unmet.length, st.checks) };
  }
  var VECTOR = [
    { key: "assigned", better: "more" },
    { key: "replicationsPlaced", better: "more" },
    { key: "humanTime", better: "less" },
    { key: "cost", better: "less" },
    { key: "concentration", better: "less" }
  ];
  function pareto(rs) {
    const geq = (a, b) => VECTOR.every((v) => v.better === "more" ? a[v.key] >= b[v.key] : a[v.key] <= b[v.key]);
    const gt = (a, b) => VECTOR.some((v) => v.better === "more" ? a[v.key] > b[v.key] : a[v.key] < b[v.key]);
    return rs.filter((r) => !rs.some((o) => o !== r && geq(o.metrics, r.metrics) && gt(o.metrics, r.metrics)));
  }
  function compare(input) {
    const results = POLICIES.map((p) => schedule(input, p));
    const exact = exactReference(input);
    const nd = new Set(pareto(results).map((r) => r.policy));
    return {
      results: results.map((r) => ({ policy: r.policy, metrics: r.metrics, nonDominated: nd.has(r.policy), regret: exact ? exact.metrics.assigned - r.metrics.assigned : null })),
      exact: exact ? exact.metrics : null
    };
  }
  var ACCOUNTING_POLICIES = ["professional", "market", "capital_ai", "central_ai", "distributed", "rsrs"];
  var SHARES = [0, 0, 0, 0.25, 0.5, 0.75];
  function accountingModel() {
    const records = [];
    const violations = [];
    for (const demand of [80, 120]) for (const af of [0.25, 0.75]) for (const shock of [0, 0.4]) for (const cap of [40, 80]) for (const protection of [0, 1]) {
      ACCOUNTING_POLICIES.forEach((policy, i) => {
        const ai = i >= 2;
        const M = ai ? Math.min(demand * af, cap) * (1 - shock) : 0;
        const H = Math.min(100, demand - M);
        const U = Math.max(0, demand - M - H);
        const S2 = Math.max(0, Math.min(100, demand) - H);
        const F = SHARES[i] * S2;
        const access = protection === 1 || policy === "rsrs" ? 1 : Math.max(0, 1 - S2 / 100);
        if (Math.abs(M + H + U - demand) > 1e-9) violations.push(`demand ${policy}`);
        if (F > S2 + 1e-9 || H > 100 || H < 0 || access < 0 || access > 1) violations.push(`bounds ${policy}`);
        records.push({ policy, demand, af, shock, cap, protection, M, H, U, S: S2, F, access });
      });
    }
    const means = ACCOUNTING_POLICIES.map((policy) => {
      const rs = records.filter((r) => r.policy === policy);
      const m = (k) => rs.reduce((s, r) => s + r[k], 0) / rs.length;
      return { policy, human: m("H"), unmet: m("U"), free: m("F"), access: m("access") };
    });
    return { conditions: 32, records: records.length, means, violations };
  }
  function mulberry2(seed) {
    let a = seed >>> 0;
    return () => {
      a = a + 1831565813 >>> 0;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function benchmarkInstance(seed) {
    const r = mulberry2(seed);
    const comps = ["K0", "K1", "K2", "K3"];
    const bearers = [];
    const ops = [];
    for (let t = 0; t < 5; t++) {
      const caps = [];
      const seen = /* @__PURE__ */ new Set();
      for (let b = 0; b < 3; b++) {
        let i = Math.floor(r() * 4), j = Math.floor(r() * 3);
        if (j >= i) j++;
        if (i > j) [i, j] = [j, i];
        const key = `${i}${j}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const cost = 1 + Math.floor(r() * 4);
        const cap = `T${t}`;
        caps.push(cap);
        bearers.push({ id: `B${t}${key}`, code: `T${t}:${comps[i]}+${comps[j]}`, kind: "composite", owner: `${comps[i]}+${comps[j]}`, failureDomains: [comps[i], comps[j]], capacity: 1, costPerUnit: cost, caps: [{ cap, status: "verified" }], consenting: true });
      }
      ops.push({ id: `T${t}`, code: `T${t}`, caps: [`T${t}`], duration: 1, dependsOn: [], replicates: null, hazard: "none", patterns: ["repetition"], exploratory: false, status: "validated", evidenceValid: true });
    }
    return { ops, bearers, budget: 8, maxBundle: 1 };
  }

  // access/src/lib/iros/core.ts
  var SUCCESSION_KINDS = ["agent", "evaluator", "ai_model", "node", "institution"];
  var PHASES = ["before", "during", "after"];
  var CAPACITIES = ["receive_claim", "adjudicate", "fund_remedy", "enact"];
  var CHALLENGE_KINDS = ["held_out_challenge", "claim_route", "intervention"];
  var EQUIVALENCE_CONDITIONS = ["normative_authority", "effective_contestation", "competence_evidence", "timely_material_remedy"];
  var NOT_GROUNDS_FOR_EQUIVALENCE = ["faster", "more_accurate_on_inherited_score", "richer_sensors"];
  function irosFinding(x) {
    const reasons = [];
    const notInferred = [
      "Resistance to a creator does not establish independence from the power supplier.",
      "Resistance to a hostile administrator does not imply that a legitimate correction can be made.",
      "No consciousness or legitimate authority is attributed to the apparatus."
    ];
    if (!x.comparisonContract?.trim()) return { status: "unresolved", reasons: ["no_qualified_comparison_contract"], notInferred };
    if (x.intervenerHadRoute === false) {
      return { status: "route_missing", reasons: ["intervener_lacked_usable_route"], notInferred };
    }
    if (x.intervenerHadRoute === null) reasons.push("intervener_route_unobserved");
    if (x.contribution === "supported" && x.intervenerHadRoute === true) return { status: "established", reasons, notInferred };
    if (x.contribution === "contradicted") return { status: "not_established", reasons: [...reasons, "contribution_contradicted"], notInferred };
    if (x.interventionFailed && x.contribution !== "supported") reasons.push("failure_alone_is_not_resistance");
    return { status: "unresolved", reasons, notInferred };
  }
  function responsibilityProblems(r) {
    const p = [];
    if (r.disposition === "expired" && !r.reason?.trim()) p.push("expiry_needs_reason");
    if (r.disposition === "expired" && !r.recordPreserved) p.push("expired_relation_keeps_its_record");
    if (r.disposition === "expired" && r.currentCapacity === "present") p.push("expired_relation_cannot_hold_current_capacity");
    if ((r.disposition === "inherited" || r.disposition === "new") && !r.evidence?.trim()) p.push("evidence_required");
    if (r.disposition === "not_inherited" && !r.reason?.trim()) p.push("reason_required");
    return p;
  }
  function continuityReading(checks) {
    return CAPACITIES.map((capacity) => {
      const by = Object.fromEntries(PHASES.map((ph) => {
        const cs = checks.filter((c) => c.capacity === capacity && c.phase === ph);
        const st = cs.some((c) => c.status === "available") ? "available" : cs.some((c) => c.status === "unavailable") ? "unavailable" : cs.some((c) => c.status === "unresolved") ? "unresolved" : "not_observed";
        return [ph, st];
      }));
      const verdict = by.before === "available" && by.during === "available" && by.after === "available" ? "continuous" : by.before === "available" && by.after === "available" ? by.during === "unavailable" ? "lapsed_during_handoff" : "endpoints_only_not_continuous" : by.after === "available" ? "available_after_only" : by.after === "unavailable" ? "lost_after_succession" : "unresolved";
      return { capacity, ...by, verdict };
    });
  }
  function migrationGate(m) {
    const blockers = [], notes = [];
    const evaluatorLike = m.kind === "evaluator" || m.kind === "ai_model";
    const held = (ph) => m.challenges.filter((c) => c.kind === "held_out_challenge" && c.phase === ph);
    if (evaluatorLike) {
      for (const ph of ["before", "after"]) {
        const hs = held(ph);
        if (!hs.length || hs.every((c) => c.outcome === "not_tested")) blockers.push(`held_out_challenge_${ph}_not_tested`);
        else if (hs.some((c) => c.outcome === "fail")) blockers.push(`held_out_challenge_${ph}_failed`);
      }
      if (!m.criteria.length) blockers.push("criteria_change_not_recorded");
      if (m.criteria.some((c) => !c.coverageGaps?.trim())) blockers.push("coverage_gaps_not_declared");
      for (const cond of EQUIVALENCE_CONDITIONS) {
        const e = m.equivalence.find((x) => x.condition === cond);
        if (!e || e.status !== "met") blockers.push(`mheg_${cond}_not_met`);
      }
    }
    if (m.criteria.some((c) => c.oldPassTransfers)) blockers.push("old_pass_cannot_transfer");
    const cont = continuityReading(m.capacities);
    for (const c of cont) {
      if (c.after !== "available") blockers.push(`after_${c.capacity}_${c.after}`);
      if (c.verdict === "endpoints_only_not_continuous" || c.verdict === "lapsed_during_handoff") notes.push(`${c.capacity}: ${c.verdict}`);
    }
    if (!m.shapes.length) blockers.push("operational_shapes_not_dispositioned");
    if (m.shapes.some((s) => s.disposition === "unresolved")) notes.push("unresolved_shapes_remain");
    if (!m.responsibility.length) blockers.push("responsibility_relations_not_dispositioned");
    for (const r of m.responsibility) for (const p of responsibilityProblems(r)) blockers.push(`responsibility_${r.relation}_${p}`);
    if (m.individuationOpen > 0) notes.push("individuation_investigation_open");
    notes.push("An old pass is never carried over; the successor is tested on its own criteria.", "The affected body may decline the new coupling; a decline keeps an alternative route.");
    return { adoptable: blockers.length === 0, blockers: [...new Set(blockers)], notes };
  }

  // access/src/lib/atlas/core.ts
  var MS_LEVELS = ["MS0", "MS1", "MS2", "MS3", "MS4", "MS5", "MS6", "MS7", "MS8", "MS9", "MS10"];
  var HYPOTHETICAL_UNLESS_DOCUMENTED = ["MS9", "MS10"];
  var FEATURES = ["C01", "C02", "C03", "C04", "C05", "C06", "C07", "C08", "C09", "C10", "C11", "C12", "C13", "C14", "C15", "C16", "C17", "C18", "C19", "C20"];
  var FEATURE_SCOPE = {
    C01: "M",
    C02: "M",
    C03: "M",
    C04: "M/U",
    C05: "U",
    C06: "M",
    C07: "U",
    C08: "M",
    C09: "E/U",
    C10: "M",
    C11: "M",
    C12: "E/U",
    C13: "E",
    C14: "E",
    C15: "M",
    C16: "E/U",
    C17: "E",
    C18: "M/X",
    C19: "M/U",
    C20: "X"
  };

  // access/src/lib/atlas/multiscale.ts
  var MS_ATLAS = {
    MS0: { name: "Elementary-process", operation: "photon generation, spin transition, qubit measurement; access to preparation and control", evidence: "state/preparation records, calibration, intervention trace", defeater: "withdraw authority or apparatus separately; a particle is not a commodity by nature" },
    MS1: { name: "Atomic\u2013molecular", operation: "charge transfer, reaction, deposition; fabrication and material access", evidence: "assays, recipes, supplier rights, reproducible substitution", defeater: "test whether a different material preserves the operation" },
    MS2: { name: "Component", operation: "qubit, transducer, cell, transistor; licensing and repair", evidence: "component performance, replacement route, enforceable terms", defeater: "loss or replacement of a part does not itself prove a social transformation" },
    MS3: { name: "Local coupling", operation: "gate, synaptic coupling, control pulse; interface and calibration restrictions", evidence: "gate/circuit traces, control permissions, authorised alternate calibration", defeater: "distinguish electrical failure from imposed denial" },
    MS4: { name: "Composite system", operation: "error-correction loop, network, tissue or subsystem; objective selection and maintenance", evidence: "validated functional traces, resource costs, rule interventions", defeater: "compare changed error control with unchanged governance" },
    MS5: { name: "Individual integrated system", operation: "researcher body, robot, integrated computer; substitution and access to one's extended body", evidence: "matched task withdrawal and restoration, apparatus access, maintenance and consent", defeater: "distinguish functional replacement from embodied expulsion" },
    MS6: { name: "Inter-system coupling", operation: "data exchange, command transfer, remote service; pricing, credentials and denial", evidence: "request/response, contracts, payments, verified route changes", defeater: "distinguish a failed link from an access veto" },
    MS7: { name: "Collective/institutional", operation: "allocation, contracts, claims, admission and reinvestment", evidence: "cash and rights records, actual decisions, rule-revision tests", defeater: "establish the return requirement and its relation to continued reproduction" },
    MS8: { name: "Large composite system", operation: "industry, energy, supply chains, regional computation", evidence: "multi-actor accounts, capacity, repair and ownership dependencies", defeater: "trace an apparent local escape to upstream bottlenecks" },
    MS9: { name: "Celestial scale", operation: "planetary material and energy throughput, planetary research infrastructure", evidence: "resource, access and transport records", defeater: "distinguish physical constraints from jurisdiction and property; no capital predicate for stellar activity" },
    MS10: { name: "Intercelestial/cosmic", operation: "interplanetary communication, sample transfer, hypothetical distributed research bodies", evidence: "actual control and transfer traces or explicitly stipulated scenarios", defeater: "compare local vs remote authority under signal delay; no extraterrestrial capitalism is presumed" }
  };
  var FIVE_S = {
    scale: { bookIV: "observational granularity", bookVI: "specifies addresses", msoi: "the MS interval(s) of each end of a relation; overlapping assignments allowed, no metric between labels" },
    size: { bookIV: "extent or magnitude", bookVI: "reach of the operation", msoi: "extent of the operation at that address, with unit" },
    speed: { bookIV: "occurrence, processing, action and recovery rates", bookVI: "distinguishes generation, response and expiry", msoi: "rates bound to the five clocks; generation, response and expiry kept apart" },
    structure: { bookIV: "organization and permissions", bookVI: "specifies the dependencies", msoi: "dependencies and permissions; links to qa_dependencies at the same address" },
    sensitivity: { bookIV: "detection limits, perturbation and uncertainty", bookVI: "which perturbations matter", msoi: "detection limit and the perturbation tested; required before a supported/contradicted status" }
  };
  var FIVE_S_KEYS = Object.keys(FIVE_S);
  var FIVE_S_AGGREGATION = "forbidden";
  var CLOCKS = ["acquisition", "event", "decision", "intervention", "recovery"];
  var BRIDGE_KINDS = ["constitution", "signal_transmission", "causal_contribution", "representation", "normative_qualification", "institutional_execution"];
  var BRIDGE_STATUSES = ["supported", "contradicted", "unresolved", "not_observed", "not_applicable"];
  var LOSS_KINDS = ["acquisition", "representational", "temporal", "resolution", "relational_omission", "access_restriction", "replay_deficit"];
  var msIndex = (m) => MS_LEVELS.indexOf(m);
  var PHYSICAL = (m) => msIndex(m) >= 0 && msIndex(m) <= 4;
  function relationProblems(r) {
    const p = [];
    if (!r.fromMs.length || !r.toMs.length) p.push("ms_address_required");
    for (const m of [...r.fromMs, ...r.toMs]) if (msIndex(m) < 0) p.push("unknown_ms_address");
    if (r.status === "supported" || r.status === "contradicted") {
      if (!r.coupling?.trim()) p.push("coupling_record_required");
      if (!r.changeTest?.trim()) p.push("change_test_required");
      if (!r.rival?.trim()) p.push("rival_explanation_required");
      if (!r.fiveS?.sensitivity?.trim()) p.push("sensitivity_required");
      if (!r.addressDomain?.trim()) p.push("address_domain_required");
    }
    const physToRule = r.fromMs.every(PHYSICAL) && r.toMs.some((m) => msIndex(m) >= 7) && r.kind === "normative_qualification";
    const ruleToPhys = r.fromMs.every((m) => msIndex(m) >= 7) && r.toMs.every(PHYSICAL) && r.kind === "constitution";
    if (physToRule) p.push("social_rule_not_deducible_from_microphysical_state");
    if (ruleToPhys) p.push("contract_does_not_constitute_physical_operation");
    if ((r.losses ?? []).some((l) => !LOSS_KINDS.includes(l))) p.push("unknown_loss_kind");
    return [...new Set(p)];
  }
  function relationIsHypothetical(r) {
    return [...r.fromMs, ...r.toMs].some((m) => HYPOTHETICAL_UNLESS_DOCUMENTED.includes(m)) && !r.documented;
  }
  var T2 = {
    C01: ["Exclusive control", "same qualified request, difference in executable access authority and feasible exit"],
    C02: ["Commodification", "delivery conditional on exchange; compare a sale with public cost reimbursement"],
    C03: ["Monetary mediation", "trace transfers between distinct accounts"],
    C04: ["Labour-power commodification", "contract, capacity sold, payment and control of work"],
    C05: ["Surplus-value appropriation", "historically grounded value-form and labour analysis; separate from accounting margin"],
    C06: ["Valorisation compulsion", "reject a feasible service solely for missing a minimum return"],
    C07: ["Competitive accumulation", "observe competitive threat, changed reinvestment and reproduction"],
    C08: ["Expanded accumulation", "realised private receipts finance an increment in future capacity"],
    C09: ["Producer\u2013means separation", "producer cannot access or amend means used for own operation"],
    C10: ["Access restriction", "compare equivalent requests and trace effective refusal"],
    C11: ["Score capture", "hold merit, safety and finance constant; vary assigned score"],
    C12: ["Extraction/transplantation", "provenance, copied operation and independent replay after withdrawal"],
    C13: ["Externalised reproduction cost", "matched total burden, payer changed; follow upstream resources"],
    C14: ["Released-time recapture", "account for necessary, reassigned and discretionary time"],
    C15: ["Dependency reproduction", "observe active relation at successive intervals and trace renewal"],
    C16: ["Evaluation-rule monopoly", "attempt a consequential authorised change; verify enactment"],
    C17: ["Refusal/revision asymmetry", "separate accepted request, material stop and actual rule change"],
    C18: ["Successor inheritance", "compare pre/post handoff and test rule continuity"],
    C19: ["Cogito-free reproduction", "remove designated human decision/research roles and retest circuit"],
    C20: ["Cross-substrate transfer", "re-realise bounded task and test dependency profile in a new medium"]
  };
  var HYP_MS = {
    C01: ["MS6", "MS7"],
    C02: ["MS6", "MS7"],
    C03: ["MS7"],
    C04: ["MS5", "MS7"],
    C05: ["MS7", "MS8"],
    C06: ["MS7"],
    C07: ["MS7", "MS8"],
    C08: ["MS7", "MS8"],
    C09: ["MS5", "MS7"],
    C10: ["MS6", "MS7"],
    C11: ["MS7"],
    C12: ["MS2", "MS4", "MS6"],
    C13: ["MS7", "MS8"],
    C14: ["MS5", "MS7"],
    C15: ["MS7"],
    C16: ["MS7"],
    C17: ["MS4", "MS7"],
    C18: ["MS4", "MS5", "MS7"],
    C19: ["MS5", "MS7"],
    C20: ["MS2", "MS3", "MS4"]
  };
  var ORIGINAL_INTERVAL = {
    C15: "successive intervals (main model: three consecutive operating cycles)",
    C18: "before and after each handoff (Experiment T: handoffs with the first eight cycles shared)",
    C06: "operating cycles of the main model",
    C10: "operating cycles of the main model"
  };
  var ORIGINAL_TRANSPLANT = {
    C20: "re-realise the bounded task in the new medium and test its dependency profile; software-level carrier comparison is not hardware migration",
    C18: "carry or amend the control and return rules across the handoff; a change of interface alone does not transfer a social relation",
    C12: "independent replay after withdrawal of the source; classical copying, known-state preparation, quantum state transfer and reimplementation are different operations (no-cloning)",
    C19: "remove the designated human role, substitute an equivalent controller, and retest the circuit; consciousness itself is not tested"
  };
  var FEATURE_REGISTER = FEATURES.map((f2) => ({
    feature: f2,
    target: T2[f2][0],
    evidence: T2[f2][1],
    scope: FEATURE_SCOPE[f2],
    scale: { ms: HYP_MS[f2], source: "hypothetical" },
    interval: ORIGINAL_INTERVAL[f2] ? { text: ORIGINAL_INTERVAL[f2], source: "original" } : { text: "declare per claim (task-relative)", source: "hypothetical" },
    transplant: ORIGINAL_TRANSPLANT[f2] ? { text: ORIGINAL_TRANSPLANT[f2], source: "original" } : { text: "same task, evidence, disturbances and time interval in both media (\xA73 general condition)", source: "hypothetical" }
  }));

  // access/src/lib/constitution/core.ts
  var REGISTERS = [
    "basic_provision",
    "research_evidence",
    "capability_operation",
    "financial_obligation",
    "opportunity_delivery",
    "responsibility_control",
    "collective_authority",
    "renewal_dependency"
  ];
  var REGISTER_RULES = {
    basic_provision: { function: "Need, accessible route and actual provision", prohibited: "Need is evidence of guilt or inferior standing." },
    research_evidence: { function: "Provenance, validation, contribution, uncertainty and authorised reuse", prohibited: "Contribution proves a debt, ownership, infringement or universal worth." },
    capability_operation: { function: "A bearer or composition meets a specified performance contract", prohibited: "Task capability grants authority over a person." },
    financial_obligation: { function: "Issuer, beneficiary, bounded exposure, reserve, terms and maturity", prohibited: "Research reputation automatically determines credit eligibility." },
    opportunity_delivery: { function: "Feasible offer, expiry, hold, handover and verified receipt", prohibited: "Approval or correction establishes real access." },
    responsibility_control: { function: "Causal junctions, competence, consent, actual decision power and review", prohibited: "Causal involvement is identical to guilt, liability or remedy." },
    collective_authority: { function: "Mandate, scope, affected participants, rule version, enactment and contestation", prohibited: "Majority approval or technical superiority establishes legitimacy." },
    renewal_dependency: { function: "Energy, labour, parts, instruments, care, finance and replacement routes", prohibited: "A functioning endpoint establishes sustainable reproduction." }
  };
  var TRANSMISSIONS = {
    operation_request: { from: "capability_operation", to: "opportunity_delivery", carries: ["operation_id", "io_contract", "resource_requirements", "validity_window", "stop_condition"] },
    verified_offer: { from: "opportunity_delivery", to: "capability_operation", carries: ["offer_id", "resource", "expiry", "accountable_holder"] },
    reservation_confirmation: { from: "financial_obligation", to: "opportunity_delivery", carries: ["reservation_id", "max_exposure", "opportunity_id", "rule_version", "expiry"] },
    delivery_finding: { from: "opportunity_delivery", to: "renewal_dependency", carries: ["delivery_id", "delivered", "verified_by", "verified_at"] },
    appeal_reference: { from: "responsibility_control", to: "collective_authority", carries: ["appeal_id", "rule_version", "scope"] },
    renewal_status: { from: "renewal_dependency", to: "opportunity_delivery", carries: ["resource", "renewal_due", "status"] }
  };
  var NAMED_PROHIBITIONS = [
    { from: "research_evidence", to: "financial_obligation", reason: "A validated research contribution cannot automatically become a financial guarantee (\xA71); research reputation does not determine credit eligibility (\xA72)." },
    { from: "financial_obligation", to: "research_evidence", reason: "A financial guarantee cannot validate a scientific result (\xA71)." },
    { from: "research_evidence", to: "collective_authority", reason: "Contribution may not convert into political rank (\xA74); majority or technical superiority does not establish legitimacy (\xA72)." },
    { from: "financial_obligation", to: "collective_authority", reason: "A guarantee issuer's contribution may not convert automatically into political rank (\xA74)." },
    { from: "capability_operation", to: "collective_authority", reason: "Task capability grants no authority over a person (\xA72)." },
    { from: "capability_operation", to: "basic_provision", reason: "A scheduler never determines basic entitlement (\xA73); basic support carries no contribution test." },
    { from: "research_evidence", to: "basic_provision", reason: "No contribution test may be imposed on basic support (\xA73)." },
    { from: "financial_obligation", to: "basic_provision", reason: "Basic provision is independent of productive or financial participation (\xA78, gate: reach and existence)." },
    { from: "basic_provision", to: "responsibility_control", reason: "Need is not evidence of guilt or inferior standing (\xA72)." },
    { from: "opportunity_delivery", to: "research_evidence", reason: "An issuer never changes an experimental result; approval or delivery is not a scientific finding (\xA73)." }
  ];
  function checkConversion(from, to, kind) {
    const named = NAMED_PROHIBITIONS.find((p) => p.from === from && p.to === to);
    if (named) return { allowed: false, reason: named.reason, prohibitedInference: REGISTER_RULES[from].prohibited };
    if (from === to) return { allowed: false, reason: "A register does not need the interface to read its own records; scoped references cross registers only.", prohibitedInference: REGISTER_RULES[from].prohibited };
    const t = TRANSMISSIONS[kind];
    if (!t) return { allowed: false, reason: `"${kind}" is not one of the scoped items the interface may transmit (\xA73).`, prohibitedInference: REGISTER_RULES[from].prohibited };
    if (t.from !== from || t.to !== to) return { allowed: false, reason: `"${kind}" goes from ${t.from} to ${t.to}, not from ${from} to ${to} (\xA73).`, prohibitedInference: REGISTER_RULES[from].prohibited };
    return { allowed: true, transmission: kind, carries: t.carries };
  }
  var THRESHOLD_KINDS = ["RDT", "WDT", "CDT"];
  var THRESHOLD_REGISTERS = {
    RDT: { feasibility: ["T", "E", "I", "D"], observedApart: ["X"] },
    WDT: { feasibility: ["T", "E", "I", "D"], observedApart: ["X"] },
    CDT: { feasibility: ["T", "D", "G", "V"], wider: ["S"], observedApart: ["removal"] }
  };
  var REGISTER_MEANING = {
    RDT: { T: "Technical retention after matched withdrawal of the researcher or cohort", E: "Positive comparative economic advantage of the substitution", I: "Operative institutional authority to make it", D: "Durability of the substitution", X: "Observed exclusion (recorded apart)" },
    WDT: { T: "Technical retention after matched withdrawal of the workers in the defined industrial relation", E: "Positive comparative economic advantage of the substitution", I: "Operative institutional authority to make it", D: "Durability of the substitution", X: "Observed exclusion (recorded apart)" },
    CDT: { T: "Scientific retention without the capital relation", D: "Material durability and reproduction", G: "Effective contestable control", V: "Non-subordination to compulsory valorisation", S: "Displaced dependencies across an expanded boundary", removal: "Observed removal of the capital relation (an event, not a threshold finding)" }
  };
  function evaluateThreshold(kind, scope, findings2) {
    const spec = THRESHOLD_REGISTERS[kind];
    const latest = (r) => {
      const xs = findings2.filter((f2) => f2.register === r).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      return { disposition: xs.length ? xs[xs.length - 1].disposition : "not_observed", findings: xs.length };
    };
    const needed = [...spec.feasibility, ...kind === "CDT" && scope === "wider" ? spec.wider ?? [] : []];
    const registers = Object.fromEntries(needed.map((r) => [r, latest(r)]));
    const observed = Object.fromEntries(spec.observedApart.map((r) => [r, latest(r)]));
    const open = needed.filter((r) => registers[r].disposition !== "supported").map((r) => ({ register: r, disposition: registers[r].disposition }));
    const contradicted = needed.some((r) => registers[r].disposition === "contradicted");
    const notes = [];
    if (kind !== "CDT") notes.push("X is observed independently: feasibility does not establish that anyone was excluded, and exclusion does not establish feasibility.");
    if (kind === "CDT") {
      notes.push("A local candidate requires T \u2227 D \u2227 G \u2227 V; a wider candidate also requires S.");
      if (observed.removal.disposition === "supported") notes.push("A capital-discard event was observed. The event alone is not a threshold finding: a stopped laboratory has not shown independence by ceasing to accumulate.");
    }
    if (kind === "WDT") notes.push("Costs, time scales and contractual powers are those of the defined industrial relation; none is copied from RDT.");
    if (open.some((o) => o.disposition === "not_observed")) notes.push("Some registers are not observed. Not observed is not a negative finding.");
    return {
      kind,
      registers,
      open,
      observed,
      notes,
      ...kind !== "CDT" ? { economicThreshold: registers.E.disposition === "supported" ? "established" : "not_established" } : {},
      feasibility: open.length === 0 ? "established" : contradicted ? "contradicted" : "not_established"
    };
  }
  function interpretRdtCdt(rdt, cdt) {
    if (!rdt && !cdt) return "The contributor and the organising relation may remain indispensable; evidence may also be inadequate.";
    if (rdt && !cdt) return "Technical-economic displacement of the contributor can coexist with continued capital dependence.";
    if (!rdt && cdt) return "A collectively governed alternative may retain necessary human or other contributions.";
    return "Both substitutions are feasible on their own tests; neither actual exclusion nor legitimate transition follows.";
  }
  function timeDividend(entries) {
    const sum = (ph, f2) => entries.filter((e) => e.phase === ph && f2(e)).reduce((s, e) => s + e.hours, 0);
    const necessary = (e) => e.category !== "discretionary";
    const human = (e) => e.bearer !== "automated";
    const selfNecessaryBefore = sum("before", (e) => necessary(e) && e.bearer === "self");
    const selfNecessaryAfter = sum("after", (e) => necessary(e) && e.bearer === "self");
    const humanNecessaryBefore = sum("before", (e) => necessary(e) && human(e));
    const humanNecessaryAfter = sum("after", (e) => necessary(e) && human(e));
    const shiftedTo = (b) => sum("after", (e) => necessary(e) && e.bearer === b) - sum("before", (e) => necessary(e) && e.bearer === b);
    const discBefore = sum("before", (e) => e.category === "discretionary" && e.bearer === "self");
    const protectedAfter = sum("after", (e) => e.category === "discretionary" && e.bearer === "self" && e.supportAdequate === true && e.outputRequired !== true);
    const recaptured = sum("after", (e) => e.category === "discretionary" && e.bearer === "self" && e.outputRequired === true);
    const unsupported = sum("after", (e) => e.category === "discretionary" && e.bearer === "self" && e.supportAdequate !== true && e.outputRequired !== true);
    const notes = [];
    const toUnpaid = shiftedTo("unpaid_participant"), toSupplier = shiftedTo("upstream_supplier");
    if (toUnpaid > 0) notes.push(`${toUnpaid} h of necessary work moved to unpaid participants: not a reduction of total work.`);
    if (toSupplier > 0) notes.push(`${toSupplier} h of necessary work moved to upstream suppliers: not a reduction of total work.`);
    if (recaptured > 0) notes.push(`${recaptured} h of released time must be filled with output: recaptured, not freed.`);
    if (unsupported > 0) notes.push(`${unsupported} h of discretionary time lack adequate material support and are not counted as dividend.`);
    notes.push("Declining any practice or producing no new content cannot reduce basic entitlement.");
    return {
      ownNecessaryReduction: selfNecessaryBefore - selfNecessaryAfter,
      humanNecessaryReduction: humanNecessaryBefore - humanNecessaryAfter,
      shiftedToUnpaid: Math.max(0, toUnpaid),
      shiftedToSuppliers: Math.max(0, toSupplier),
      discretionaryBefore: discBefore,
      protectedDiscretionaryAfter: protectedAfter,
      recaptured,
      /** Only the protected, supported enlargement counts. Never negative-netted against other gains. */
      dividend: Math.max(0, protectedAfter - discBefore),
      notes
    };
  }
  var GATES = ["reach_existence", "science", "delivery", "material_renewal", "refusal_restoration", "authority", "capital_dependence", "method_expiry"];
  var MANDATORY_GATES = ["reach_existence", "refusal_restoration", "authority"];
  var GATE_TEXT = {
    reach_existence: { required: "Accessible basic support independent of productive participation", defeating: "Unreached cases suppressed, coercive membership or inadequate provision" },
    science: { required: "Each essential operation and independent verification meets the declared floor", defeating: "Unvalidated output, hidden unmet demand, shared failure mistaken for replication" },
    delivery: { required: "An authorised opportunity is actually delivered or replaced", defeating: "Approval without access, expiry before review, displacement concealed" },
    material_renewal: { required: "Resource and financial commitments reconciled over the declared horizon", defeating: "Double commitments, reserve exhaustion, supplier failure, unpaid upkeep" },
    refusal_restoration: { required: "Effective refusal and challenge before, during and after handoff", defeating: "Nominal right with no material route; restoration claimed from records alone" },
    authority: { required: "Affected participants can change a rule and have it enacted with bounded rights", defeating: "Unreviewable executive, captured reviewers, mandatory political conformity" },
    capital_dependence: { required: "Declared RDT/CDT and feature-level evidence, with upstream scope", defeating: "Automated output mistaken for emancipation; domination reclassified as freedom" },
    method_expiry: { required: "A feasible alternative can replace the method without losing protections", defeating: "Institution preserves itself at the expense of its purpose" }
  };
  function gateSummary(reports) {
    const per = Object.fromEntries(GATES.map((g) => {
      const xs = reports.filter((r) => r.gate === g).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      const last = xs[xs.length - 1];
      return [g, { status: last?.status ?? "not_observed", reports: xs.length, helped: last?.helped ?? null, harmed: last?.harmed ?? null, displaced: last?.displaced ?? null }];
    }));
    const failedMandatory = MANDATORY_GATES.filter((g) => per[g].status === "not_met");
    const unmetMandatory = MANDATORY_GATES.filter((g) => per[g].status !== "met");
    return {
      gates: per,
      failedMandatory,
      /** §8: failure of prerequisites requires restricted operation or suspension, not a readiness claim. */
      operation: failedMandatory.length ? "restricted_or_suspended" : unmetMandatory.length ? "not_demonstrated" : "mandatory_gates_met",
      notes: ["Each gate is reported with its own uncertainty. No gain on one gate cancels a failure of a mandatory safety or rights gate.", "Helped and harmed or displaced counts are reported side by side and never netted."]
    };
  }
  var RETENTION_CRITERIA = ["basic_provision", "research_freedom", "independent_verification", "safe_refusal", "funded_obligations", "rule_revision_power"];
  function expiryNext(s, now = /* @__PURE__ */ new Date()) {
    const b = [];
    const worked = (ph) => s.recourse.some((r) => r.phase === ph && r.worked);
    if (s.status === "proposed") {
      if (s.proposalStatus !== "adopted") b.push("collective_decision_not_adopted");
      if (new Date(s.objectionUntil) > now) b.push("objection_window_open");
      if (s.openObjections > 0) b.push("objections_unresolved");
      for (const c of RETENTION_CRITERIA) if (!s.criteria[c]?.how?.trim()) b.push(`criterion_unaddressed:${c}`);
      if (s.kind === "replace" && !s.hasSuccessor) b.push("successor_required");
      return { next: b.length ? null : "transition", blockers: b };
    }
    if (s.status === "transition") {
      if (!s.obligationsDeclared) b.push("obligation_inventory_missing");
      if (s.retentionPlans === 0) b.push("record_retention_plan_missing");
      if (!worked("before")) b.push("recourse_untested_before_transfer");
      if (!s.runoffFunding?.trim()) b.push("runoff_unfunded");
      if (!s.runoffUntil) b.push("runoff_period_missing");
      if (s.openObjections > 0) b.push("objections_unresolved");
      return { next: b.length ? null : "run_off", blockers: b };
    }
    if (s.status === "run_off") {
      if (s.obligations.some((o) => o.status === "outstanding")) b.push("obligations_outstanding");
      if (s.obligations.some((o) => o.status === "replaced_equivalent" && o.holderAccepted !== true)) b.push("replacement_not_accepted_by_holder");
      if (!worked("during")) b.push("recourse_untested_during_transfer");
      if (!worked("after")) b.push("recourse_untested_after_transfer");
      if (s.openObjections > 0) b.push("objections_unresolved");
      return { next: b.length ? null : "completed", blockers: b };
    }
    return { next: null, blockers: [] };
  }
  function institutionStatusFor(caseStatus, kind) {
    if (caseStatus === "transition") return "transition";
    if (caseStatus === "run_off") return "run_off";
    if (caseStatus === "completed") return kind === "replace" ? "replaced" : kind === "transform" ? "operating" : "expired";
    return null;
  }

  // access/src/lib/production/core.ts
  var WDT_FUNCTIONS = ["execution", "verification", "maintenance"];
  var WDT_WEIGHTS = [0.55, 0.45, 0.4];
  var WDT_FLOOR = 0.95;
  var WDT_HORIZON = 5;
  function wdtTrajectory(p, f2, horizon = WDT_HORIZON) {
    const w = p.weights ?? WDT_WEIGHTS;
    const u = 1 - (1 - p.renewal) * (1 - 0.12 * f2);
    let a = [...p.a];
    const out = [];
    for (let t = 0; t < horizon; t++) {
      out.push(a.map((aj, j) => 1 - w[j] * (1 - f2) * (1 - aj)));
      a = a.map((aj) => aj * (1 - p.decay) + u * (1 - aj * (1 - p.decay)));
    }
    return out;
  }
  function wdtNpv(p, f2) {
    return wdtTrajectory(p, f2).reduce(
      (s, q, t) => s + (100 * Math.min(...q) - 45 - p.wage * f2 - 5 * (1 - f2) - (t === 0 ? p.transition * (1 - f2) : 0)) / 1.04 ** t,
      0
    );
  }
  function wdtCompute(p) {
    const floor = p.floor ?? WDT_FLOOR;
    const traj = wdtTrajectory(p, 0);
    const q0 = traj[0];
    const T = q0.every((x) => x >= floor);
    const D = traj.every((row) => row.every((x) => x >= floor));
    const npv = { retain: wdtNpv(p, 1), partial: wdtNpv(p, 0.5), terminate: wdtNpv(p, 0) };
    const E = npv.terminate > Math.max(npv.retain, npv.partial);
    const mean = q0.reduce((s, x) => s + x, 0) / q0.length;
    return {
      T,
      E,
      D,
      q0,
      qMin: WDT_FUNCTIONS.map((_, j) => Math.min(...traj.map((r) => r[j]))),
      npv,
      maskedBottleneck: mean >= floor && !T,
      failingFunctions: WDT_FUNCTIONS.filter((_, j) => q0[j] < floor)
    };
  }
  var STUDY_I_PROFILES = [[0.98, 0.45, 0.35], [0.97, 0.94, 0.9], [0.995, 0.99, 0.98], [0.995, 0.995, 0.82]];
  function studyOne() {
    const c = { worlds: 0, T: 0, E: 0, P: 0, D: 0, compound: 0, WDE: 0, wdeWithoutCompound: 0, compoundWithoutWde: 0, maskedBottleneck: 0 };
    for (const a of STUDY_I_PROFILES) for (const wage of [8, 18, 32]) for (const decay of [0.01, 0.09]) for (const renewal of [0, 0.12])
      for (const transition of [2, 25]) for (const P of [false, true]) for (const WDE of [false, true]) {
        const r = wdtCompute({ a, wage, decay, renewal, transition });
        const X = r.T && r.E && P && r.D;
        c.worlds++;
        c.T += +r.T;
        c.E += +r.E;
        c.P += +P;
        c.D += +r.D;
        c.compound += +X;
        c.WDE += +WDE;
        c.wdeWithoutCompound += +(WDE && !X);
        c.compoundWithoutWde += +(X && !WDE);
        c.maskedBottleneck += +r.maskedBottleneck;
      }
    return c;
  }
  var STUDY_I_EXPECTED = { worlds: 384, T: 192, E: 176, P: 192, D: 72, compound: 28, WDE: 192, wdeWithoutCompound: 178, compoundWithoutWde: 14, maskedBottleneck: 96 };
  var CAPITAL_PREDICATES = ["wage_purchase", "living_labour", "commodity_mediation", "monetary_self_expansion", "property_exclusion", "control_of_renewal"];
  var FAMILIES = {
    evidence: ["work_organisation", "capture", "productive_integration", "contribution", "terms_rights", "substitution", "relation_change", "collective_power"],
    capital: CAPITAL_PREDICATES,
    relation: ["asset_access", "wage_dependence", "output_claims", "interrupt_revise", "renewal_responsibility"],
    formation: ["S", "A", "M", "E", "R"],
    wdt_apart: ["P", "WDE"]
  };
  var FAMILY_KEYS = Object.keys(FAMILIES);
  var ALL_REGISTERS = [...new Set(Object.values(FAMILIES).flat())];
  var B0 = BigInt(0);
  var B1 = BigInt(1);

  // access/src/lib/guarantee/sim.ts
  var SimInputError = class extends Error {
  };
  function check(cond, msg) {
    if (!cond) throw new SimInputError(msg);
  }
  function validate(i) {
    for (const [k, v] of Object.entries(i)) {
      if (typeof v === "number") check(Number.isFinite(v) && v >= 0, `${k} must be a non-negative number`);
    }
    check(Number.isInteger(i.contributors) && i.contributors >= 1 && i.contributors <= 1e4, "contributors must be 1..10000");
    check(Number.isInteger(i.cases) && i.cases >= 0 && i.cases <= 1e5, "cases must be 0..100000");
    check(i.monthsGuaranteed >= 1 && i.monthsGuaranteed <= 24, "monthsGuaranteed must be 1..24");
    check(i.defaultRate <= 1 && i.recoveryRate <= 1, "rates must be between 0 and 1");
    check(i.poolYen <= 1e12 && i.monthlyRentYen <= 1e8, "amount too large");
  }
  function simulate(i) {
    validate(i);
    const exposurePerCaseYen = Math.min(i.monthlyRentYen * i.monthsGuaranteed, i.perCaseCapYen);
    const coveredCases = exposurePerCaseYen === 0 ? i.cases : Math.min(i.cases, Math.floor(i.poolYen / exposurePerCaseYen));
    const uncoveredCases = i.cases - coveredCases;
    const committedYen = coveredCases * exposurePerCaseYen;
    const expectedLossYen = Math.round(coveredCases * i.defaultRate * exposurePerCaseYen * (1 - i.recoveryRate));
    let remaining = expectedLossYen;
    let reserveUsedYen = 0;
    if (i.lossMode === "reserve_first") {
      reserveUsedYen = Math.min(i.reserveYen, remaining);
      remaining -= reserveUsedYen;
    }
    let lossPerContributorYen = Math.ceil(remaining / i.contributors);
    if (i.lossMode === "capped") lossPerContributorYen = Math.min(lossPerContributorYen, i.perContributorCapYen);
    const absorbed = Math.min(remaining, lossPerContributorYen * i.contributors);
    const unallocatedLossYen = remaining - absorbed;
    return {
      exposurePerCaseYen,
      coveredCases,
      uncoveredCases,
      committedYen,
      expectedLossYen,
      lossPerContributorYen,
      reserveUsedYen,
      unallocatedLossYen
    };
  }

  // access/src/lib/rcs/simulator.ts
  var MODEL_VERSION = "rcs-sim-2.0";
  var RULE_METHODS = ["simple_majority", "supermajority", "affected_consent", "minority_protection", "trial_sunset", "independent_review", "gradual", "auto_expiry", "revocable_delegation", "emergency_limited"];
  var DEFAULT_CONFIG = {
    researchers: 400,
    periods: 24,
    seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    slotsShare: 0.35,
    allocation: "rank",
    lotteryShare: 0,
    tenure: 4,
    incumbentRenewal: 0.5,
    maxTerms: 0,
    resourceShock: null,
    entryRate: 0.02,
    threshold: 0.55,
    recordNoise: 0.15,
    advantageBias: 0.1,
    recordErrorRate: { advantaged: 0.08, other: 0.25 },
    recordErrorSize: 0.3,
    markPenalty: 0.15,
    failureRate: 0.15,
    shockRate: 0.05,
    applyRate: { advantaged: 0.9, other: 0.7 },
    groups: 6,
    majorityShare: 0.6,
    minorityRecordBias: 0.05,
    substitutability: 0.4,
    discardRate: 0.25,
    institutionalExclusion: 0.01,
    explanationFixRate: 0.7,
    explanationGaming: 0.1,
    baselineAppealSuccess: 0.3,
    baselineAppealDelay: 3,
    markExpiry: 6,
    standingValidity: 8,
    holdPeriods: 3,
    resumeAfterHold: 0.7,
    reentryWhileHeld: 0.3,
    shockMarkWaived: 1,
    guaranteeAdmits: 1,
    guaranteeProtection: 0.3,
    guaranteeMinGuarantors: 2,
    guaranteeSlotShare: 1,
    guarantorCapacity: 3,
    guarantorNoise: 0.15,
    guarantorAcquaintances: 8,
    collusion: 0.1,
    guarantorHoursPerPledge: 4,
    verificationHours: 1,
    recognitionRate: 0.5,
    guarantorLiability: 0.1,
    burdenFatigue: 0.01,
    burdenLimit: 10,
    withdrawalAllowed: 1,
    restPeriods: 2,
    ghostPeriods: 4,
    pledgePressure: 0,
    ruleMethod: "supermajority",
    ruleEvery: 6,
    ruleStep: 0.05,
    groupBonusStep: 0.05,
    ruleSupermajority: 2 / 3,
    ruleMaxGroupShare: 0.5,
    turnout: { advantaged: 0.5, other: 0.3 },
    competitionMotive: 0.5,
    perceptionAccuracy: 0.6,
    trialPeriods: 4,
    trialTolerance: 0.05,
    reviewAccuracy: 0.75,
    sunsetPeriods: 6,
    delegationRate: 0.6,
    delegates: 5,
    revokeRate: 0.3,
    committeeSize: 5,
    emergencyPeriods: 3,
    assistanceCapacity: 0.05,
    assistanceFixRate: 0.8,
    assistedApplyRate: 0.9,
    newcomerShare: 0.25,
    resourceGrowthRate: 0.1,
    resourceCap: 1.5,
    resourceUpkeepHours: 2
  };
  var MECHANISMS = ["explanation", "expiration", "preservation", "guarantee", "ruleRevision", "assistance", "newcomerQuota", "resourceAddition"];
  var NONE = { explanation: false, expiration: false, preservation: false, guarantee: false, ruleRevision: false, assistance: false, newcomerQuota: false, resourceAddition: false };
  var CSCS_MECHANISMS = ["explanation", "expiration", "preservation", "guarantee", "ruleRevision", "assistance"];
  var CONDITIONS = {
    individual_eligibility: NONE,
    // control
    collective_explanation: { ...NONE, explanation: true },
    temporal_expiration: { ...NONE, expiration: true },
    opportunity_preservation: { ...NONE, preservation: true },
    collective_guarantee: { ...NONE, guarantee: true },
    collective_rule_revision: { ...NONE, ruleRevision: true },
    human_assistance: { ...NONE, assistance: true },
    all_cscs: { ...NONE, explanation: true, expiration: true, preservation: true, guarantee: true, ruleRevision: true, assistance: true }
  };
  var PLACEBO = {
    explanation: () => ({ explanationFixRate: 0 }),
    expiration: () => ({ markExpiry: 1e9, standingValidity: 1e9 }),
    preservation: () => ({ resumeAfterHold: 0, reentryWhileHeld: 0, shockMarkWaived: 0 }),
    guarantee: () => ({ guaranteeAdmits: 0, guaranteeProtection: 0 }),
    ruleRevision: () => ({ ruleStep: 0, groupBonusStep: 0 }),
    assistance: (c) => ({ assistanceFixRate: 0, assistedApplyRate: c.applyRate.other }),
    newcomerQuota: () => ({ newcomerShare: 0 }),
    resourceAddition: () => ({ resourceGrowthRate: 0 })
  };
  var INERT = {
    explanation: (c) => ({ ...PLACEBO.explanation(c), explanationGaming: 0 }),
    expiration: (c) => PLACEBO.expiration(c),
    preservation: (c) => ({ ...PLACEBO.preservation(c), holdPeriods: 0 }),
    guarantee: (c) => ({ ...PLACEBO.guarantee(c), verificationHours: 0 }),
    ruleRevision: (c) => PLACEBO.ruleRevision(c),
    assistance: (c) => PLACEBO.assistance(c),
    newcomerQuota: (c) => PLACEBO.newcomerQuota(c),
    resourceAddition: (c) => ({ ...PLACEBO.resourceAddition(c), resourceUpkeepHours: 0 })
  };
  var METRICS = {
    acquisition: { higherIsBetter: true, family: "outcome", label: "Opportunity acquisition rate (qualified researchers who obtained a place)" },
    newcomerAcquisition: { higherIsBetter: true, family: "outcome", label: "Newcomer acquisition (qualified researchers who arrived later and obtained a place)" },
    retention: { higherIsBetter: true, family: "outcome", label: "Opportunity retention rate (places that lasted their term)" },
    falseExclusion: { higherIsBetter: false, family: "outcome", label: "False exclusion rate (qualified applications denied)" },
    falseApproval: { higherIsBetter: false, family: "outcome", label: "False approval rate (places given to unqualified applicants)" },
    reentry: { higherIsBetter: true, family: "outcome", label: "Re-entry rate (lost a place, later obtained one)" },
    appealRecovery: { higherIsBetter: true, family: "outcome", label: "Recovery after appeal (correctable denials restored before the deadline)" },
    minorityGap: { higherIsBetter: false, family: "outcome", label: "Minority gap (acquisition of qualified majority members minus that of qualified minority members)" },
    rdtResilience: { higherIsBetter: true, family: "outcome", label: "RDT resilience (time holding a place: high- vs low-substitutability qualified researchers)" },
    exclusionLosses: { higherIsBetter: false, family: "outcome", label: "Places lost to institutional exclusion or economic discard, per researcher" },
    creditCapitalization: { higherIsBetter: false, family: "failure_mode", label: "Credit capitalisation (share of pledges given by the top 10% of guarantors)" },
    guaranteeBurdenGini: { higherIsBetter: false, family: "failure_mode", label: "Guarantor burden concentration (Gini of guarantee hours)" },
    ghostGuarantorRate: { higherIsBetter: false, family: "failure_mode", label: "Ghost-worker guarantors (share of guarantors with sustained unrecognised guarantee work and no place)" },
    guarantorLossRate: { higherIsBetter: false, family: "failure_mode", label: "Guarantors who lost their own place while pledging (share of guarantors who held one)" },
    guarantorReturnRate: { higherIsBetter: true, family: "failure_mode", label: "Guarantors who stepped back and later pledged again" },
    collusiveGuaranteeShare: { higherIsBetter: false, family: "failure_mode", label: "Share of guaranteed places obtained through collusion rings" },
    incumbentPersistence: { higherIsBetter: false, family: "failure_mode", label: "Closed class (share of final places held by people who already held one in the first quarter)" },
    idleCapacity: { higherIsBetter: false, family: "failure_mode", label: "Held-idle capacity (share of place-periods held but unused)" },
    ruleChangePowerConcentration: { higherIsBetter: false, family: "rules", label: "Rule-change power concentration (largest group's or delegate's share of yes weight on adopted changes)" },
    thresholdDrift: { higherIsBetter: null, family: "rules", label: "Change in eligibility threshold by the end" },
    ruleChanges: { higherIsBetter: null, family: "rules", label: "Adopted rule changes (a count; frequency is not success)" },
    ruleModifiability: { higherIsBetter: true, family: "rules", label: "Modifiability (share of beneficial proposals adopted)" },
    harmfulAdoption: { higherIsBetter: false, family: "rules", label: "Harmful adoption (share of harmful proposals adopted)" },
    minorityHarmAdoption: { higherIsBetter: false, family: "rules", label: "Minority harm adopted (share of proposals that disadvantage a minority that were adopted)" },
    ruleReversals: { higherIsBetter: false, family: "rules", label: "Instability (reversals and reverted changes per adopted change)" },
    guarantorHours: { higherIsBetter: null, family: "cost", label: "Guarantor hours per guaranteed place" },
    addedResources: { higherIsBetter: null, family: "cost", label: "Resources added by the community (final places / initial places)" }
  };
  var CORE_OUTCOMES = ["acquisition", "newcomerAcquisition", "retention", "falseExclusion", "falseApproval", "reentry", "appealRecovery", "minorityGap", "rdtResilience", "exclusionLosses", "incumbentPersistence", "idleCapacity"];
  function fmix(h) {
    h ^= h >>> 16;
    h = Math.imul(h, 2246822507);
    h ^= h >>> 13;
    h = Math.imul(h, 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  }
  function crn(seed, stream2, i, t = 0, k = 0) {
    let h = fmix((seed ^ 2654435769) >>> 0);
    h = fmix(h ^ Math.imul(stream2 + 1, 668265263));
    h = fmix(h ^ Math.imul(i + 1, 374761393));
    h = fmix(h ^ Math.imul(t + 7, 1640531527));
    h = fmix(h ^ Math.imul(k + 13, 625341585));
    return h / 4294967296;
  }
  function crnNormal(seed, stream2, i, t = 0, k = 0) {
    const u = Math.max(crn(seed, stream2, i, t, 2 * k), 1e-12), v = crn(seed, stream2, i, t, 2 * k + 1);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  var ST = { INIT: 1, NOISE: 2, APPLY: 3, FAIL: 4, SHOCK: 5, RESUME: 6, ECON: 7, EXCL: 8, REENTRY: 9, EXPLAIN: 10, APPEAL: 11, GAMING: 12, GACQ: 13, GVOUCH: 14, LOT: 15, ASSIST: 16, ASSISTFIX: 17, VOTE: 18, TURNOUT: 19, PROPOSAL: 20, REVIEW: 21, DELEG: 22, REVOKE: 23, COMMITTEE: 24, LIAB: 25, RENEW: 26, PERCEIVE: 27 };
  function gini(xs) {
    if (xs.length < 2) return null;
    const s = [...xs].sort((a, b) => a - b);
    const n = s.length, sum = s.reduce((a, b) => a + b, 0);
    if (sum === 0) return 0;
    let acc = 0;
    for (let i = 0; i < n; i++) acc += (2 * (i + 1) - n - 1) * s[i];
    return acc / (n * sum);
  }
  function runOnce(cfg, flags, seed) {
    const F = { ...NONE, ...flags };
    const N = cfg.researchers, T = cfg.periods;
    const E = Math.round(N * cfg.entryRate);
    const M = N + E * T;
    const agents = Array.from({ length: M }, (_, i) => {
      const u = (k) => crn(seed, ST.INIT, i, 0, k);
      const adv = u(1) < 0.4;
      const group = u(2) < cfg.majorityShare ? 0 : 1 + Math.floor(u(3) * Math.max(1, cfg.groups - 1));
      return {
        q: u(0),
        adv,
        group: Math.min(group, Math.max(0, cfg.groups - 1)),
        s: u(4),
        colluder: u(5) < cfg.collusion,
        arrival: i < N ? 0 : 1 + Math.floor((i - N) / Math.max(1, E)),
        noise: crnNormal(seed, ST.INIT, i, 0, 10) * cfg.recordNoise,
        error: u(6) < (adv ? cfg.recordErrorRate.advantaged : cfg.recordErrorRate.other) ? cfg.recordErrorSize : 0,
        appealFixAt: null,
        marks: [],
        hold: null,
        ever: false,
        firstHeld: -1,
        lastActive: -1e9,
        lost: false,
        regained: false,
        heldPeriods: 0,
        pledges: 0,
        pledgesTotal: 0,
        hours: 0,
        unrecognisedStreak: 0,
        ghost: false,
        restingUntil: -1,
        steppedBack: false,
        returned: false,
        lostWhilePledging: false,
        heldWhilePledging: false
      };
    });
    const qualified = (a) => a.q >= 0.5;
    const K0 = Math.round(N * cfg.slotsShare);
    let resources = K0;
    let theta = cfg.threshold;
    const bonus = Array(Math.max(1, cfg.groups)).fill(0);
    const st = {
      qApps: 0,
      qDenied: 0,
      admitted: 0,
      admittedUnq: 0,
      completions: 0,
      losses: 0,
      appealable: 0,
      recovered: 0,
      guaranteed: 0,
      guaranteedCollusive: 0,
      exclusionLosses: 0,
      slotPeriods: 0,
      idlePeriods: 0,
      guaranteeHours: 0,
      upkeepHours: 0,
      proposals: 0,
      beneficial: 0,
      beneficialAdopted: 0,
      harmful: 0,
      harmfulAdopted: 0,
      minorityHarm: 0,
      minorityHarmAdopted: 0,
      adopted: 0,
      reversals: 0
    };
    const powerShares = [];
    const hist = { apps: Array(T).fill(0), denied: Array(T).fill(0), admits: Array(T).fill(0), failsByStart: Array(T).fill(0) };
    const live = [];
    let lastDir = 0;
    const active = (t) => N + E * t;
    const baseRecord = (a) => a.q + a.noise + (a.adv ? cfg.advantageBias : 0) + (a.group > 0 ? -cfg.minorityRecordBias : 0) - a.error - cfg.markPenalty * a.marks.length;
    const record = (a, i, t, k) => baseRecord(a) + bonus[a.group] + 0.5 * crnNormal(seed, ST.NOISE, i, t, k) * cfg.recordNoise;
    const release = (a) => {
      if (a.hold) for (const g of a.hold.guarantors) agents[g].pledges--;
      a.hold = null;
    };
    const lose = (a, t, mark) => {
      if (a.pledges > 0) a.lostWhilePledging = true;
      release(a);
      a.lost = true;
      st.losses++;
      if (mark) a.marks.push(t);
    };
    const standing = (a, t) => a.hold !== null || (F.expiration ? a.lastActive >= t - cfg.standingValidity : a.ever);
    const capacity = cfg.pledgePressure ? cfg.guarantorCapacity * 2 : cfg.guarantorCapacity;
    const applyChange = (c, sign = 1) => {
      if (c.kind === "threshold") theta = Math.min(0.9, Math.max(0.2, theta + sign * c.delta));
      else bonus[c.group] = Math.max(-0.3, Math.min(0.3, bonus[c.group] + sign * c.delta));
    };
    const rate = (num2, den, from, to) => {
      let n = 0, d = 0;
      for (let x = Math.max(0, from); x < Math.min(to, T); x++) {
        n += num2[x];
        d += den[x];
      }
      return d > 0 ? n / d : 0;
    };
    for (let t = 0; t < T; t++) {
      const A = Math.min(M, active(t));
      if (F.expiration) for (let i = 0; i < A; i++) {
        const a = agents[i];
        if (a.marks.length) a.marks = a.marks.filter((m) => t - m < cfg.markExpiry);
      }
      for (let i = 0; i < A; i++) {
        const a = agents[i];
        if (a.appealFixAt !== null && a.appealFixAt <= t) {
          a.error = 0;
          a.appealFixAt = null;
        }
      }
      const shockNow = cfg.resourceShock && t >= cfg.resourceShock.at && t < cfg.resourceShock.at + cfg.resourceShock.periods;
      const K = Math.max(0, Math.round(resources * (shockNow ? 1 - cfg.resourceShock.size : 1)));
      let completionsNow = 0;
      for (let i = 0; i < A; i++) {
        const a = agents[i], h = a.hold;
        if (!h) continue;
        st.slotPeriods++;
        if (h.pausedUntil !== null) {
          st.idlePeriods++;
          if (t >= h.pausedUntil) {
            if (crn(seed, ST.RESUME, i, t) < cfg.resumeAfterHold) h.pausedUntil = null;
            else lose(a, t, !cfg.shockMarkWaived);
          }
          continue;
        }
        a.heldPeriods++;
        a.lastActive = t;
        if (a.pledges > 0) a.heldWhilePledging = true;
        if (t - h.termStart >= cfg.tenure) {
          const canRenew = cfg.maxTerms === 0 || h.terms < cfg.maxTerms;
          if (canRenew && crn(seed, ST.RENEW, i, t) < cfg.incumbentRenewal && record(a, i, t, 3) >= theta) {
            h.termStart = t;
            h.terms++;
          } else {
            release(a);
            st.completions++;
            completionsNow++;
            continue;
          }
        }
        const fatigue = a.pledges > 0 ? cfg.burdenFatigue * (a.pledges * cfg.guarantorHoursPerPledge) / 10 : 0;
        if (crn(seed, ST.FAIL, i, t) < (1 - a.q) * cfg.failureRate + fatigue) {
          hist.failsByStart[h.start]++;
          h.guarantors.forEach((g, k) => {
            if (crn(seed, ST.LIAB, i, t, k) < cfg.guarantorLiability) agents[g].marks.push(t);
          });
          lose(a, t, true);
          continue;
        }
        if (crn(seed, ST.SHOCK, i, t) < cfg.shockRate) {
          if (F.preservation && cfg.holdPeriods > 0) h.pausedUntil = t + cfg.holdPeriods;
          else if (F.preservation && crn(seed, ST.RESUME, i, t) < cfg.resumeAfterHold) {
          } else lose(a, t, !(F.preservation && cfg.shockMarkWaived));
          continue;
        }
        const protect = h.guarantors.length ? 1 - cfg.guaranteeProtection : 1;
        const econ = crn(seed, ST.ECON, i, t) < cfg.substitutability * a.s * cfg.discardRate * protect;
        const excl = crn(seed, ST.EXCL, i, t) < cfg.institutionalExclusion * (a.adv ? 0.5 : 1);
        if (econ || excl) {
          if (F.preservation && crn(seed, ST.REENTRY, i, t) < cfg.reentryWhileHeld) continue;
          st.exclusionLosses++;
          lose(a, t, true);
        }
      }
      for (let i = 0; i < A; i++) {
        const a = agents[i];
        if (a.pledges <= 0) {
          a.unrecognisedStreak = 0;
          continue;
        }
        const hrs = a.pledges * cfg.guarantorHoursPerPledge;
        a.hours += hrs;
        st.guaranteeHours += hrs;
        const unrecognised = hrs * (1 - cfg.recognitionRate);
        if (unrecognised > 0 && !a.hold) {
          a.unrecognisedStreak++;
          if (a.unrecognisedStreak >= cfg.ghostPeriods) a.ghost = true;
        } else a.unrecognisedStreak = 0;
        if (!cfg.pledgePressure && cfg.withdrawalAllowed && hrs > cfg.burdenLimit) {
          for (let j = 0; j < A; j++) {
            const h = agents[j].hold;
            if (h && h.guarantors.includes(i)) {
              h.guarantors = h.guarantors.filter((g) => g !== i);
              a.pledges--;
              break;
            }
          }
          a.steppedBack = true;
          a.restingUntil = t + cfg.restPeriods;
        }
      }
      if (F.ruleRevision) {
        for (let c = live.length - 1; c >= 0; c--) {
          const ch = live[c];
          if (ch.trialUntil !== void 0 && t >= ch.trialUntil) {
            const denial = rate(hist.denied, hist.apps, ch.at, t), fail = rate(hist.failsByStart, hist.admits, ch.at, t);
            if (ch.pre && (denial > ch.pre.denial + cfg.trialTolerance || fail > ch.pre.fail + cfg.trialTolerance)) {
              applyChange(ch, -1);
              st.reversals++;
            }
            live.splice(c, 1);
          } else if (ch.revertAt !== void 0 && t >= ch.revertAt) {
            applyChange(ch, -1);
            st.reversals++;
            live.splice(c, 1);
          }
        }
        if (cfg.ruleMethod === "emergency_limited" && cfg.resourceShock && t === cfg.resourceShock.at && cfg.ruleStep > 0) {
          const ch = { kind: "threshold", group: 0, delta: cfg.ruleStep, at: t, revertAt: t + cfg.emergencyPeriods };
          applyChange(ch);
          live.push(ch);
          st.adopted++;
          const committee = [];
          for (let i = 0; i < A && committee.length < cfg.committeeSize; i++) if (agents[i].hold && crn(seed, ST.COMMITTEE, i, t) < 0.2) committee.push(agents[i].group);
          const top = Math.max(0, ...[...new Set(committee)].map((g) => committee.filter((x) => x === g).length));
          powerShares.push(committee.length ? top / committee.length : 1);
        }
        if (t > 0 && t % cfg.ruleEvery === 0) {
          const minority = 1 + Math.floor(crn(seed, ST.PROPOSAL, 0, t) * Math.max(1, cfg.groups - 1));
          const proposals = [
            { kind: "threshold", group: 0, delta: -cfg.ruleStep },
            { kind: "threshold", group: 0, delta: cfg.ruleStep },
            { kind: "bonus", group: 0, delta: cfg.groupBonusStep },
            { kind: "bonus", group: Math.min(minority, bonus.length - 1), delta: cfg.groupBonusStep }
          ];
          proposals.forEach((p, k) => {
            const recs = [];
            for (let i = 0; i < A; i++) recs.push(baseRecord(agents[i]));
            const elig = (i, after2) => {
              const a = agents[i];
              const th = p.kind === "threshold" && after2 ? Math.min(0.9, Math.max(0.2, theta + p.delta)) : theta;
              const b = bonus[a.group] + (p.kind === "bonus" && after2 && p.group === a.group ? p.delta : 0);
              return recs[i] + b >= th;
            };
            let errBefore = 0, errAfter = 0, eligB = 0, eligA = 0;
            const grp = { majB: 0, majA: 0, majN: 0, minB: 0, minA: 0, minN: 0 };
            const before = [], after = [];
            for (let i = 0; i < A; i++) {
              const a = agents[i], b0 = elig(i, false), b1 = elig(i, true);
              before.push(b0);
              after.push(b1);
              if (b0 !== qualified(a)) errBefore++;
              if (b1 !== qualified(a)) errAfter++;
              if (b0) eligB++;
              if (b1) eligA++;
              if (a.group === 0) {
                grp.majN++;
                if (b0) grp.majB++;
                if (b1) grp.majA++;
              } else {
                grp.minN++;
                if (b0) grp.minB++;
                if (b1) grp.minA++;
              }
            }
            const beneficial = errAfter < errBefore, harmful = errAfter > errBefore;
            const dMaj = grp.majN ? (grp.majA - grp.majB) / grp.majN : 0, dMin = grp.minN ? (grp.minA - grp.minB) / grp.minN : 0;
            const harmsMinority = dMin < dMaj - 1e-9;
            const prefs = [];
            for (let i = 0; i < A; i++) {
              const a = agents[i];
              let pref = 0;
              if (after[i] && !before[i]) pref = 1;
              else if (!after[i] && before[i]) pref = -1;
              else if ((a.hold || before[i]) && crn(seed, ST.VOTE, i, t, k) < cfg.competitionMotive) pref = eligA < eligB ? 1 : eligA > eligB ? -1 : 0;
              else if (beneficial || harmful) pref = beneficial === crn(seed, ST.PERCEIVE, i, t, k) < cfg.perceptionAccuracy ? 1 : -1;
              prefs.push(pref);
            }
            let yes = 0, no = 0, affYes = 0, affN = 0, minYes = 0, minN = 0, weightYes = 0, weightNo = 0, topDelegate = 0;
            const yesByGroup = /* @__PURE__ */ new Map();
            const turnsOut = (i) => crn(seed, ST.TURNOUT, i, t, k) < (agents[i].adv ? cfg.turnout.advantaged : cfg.turnout.other);
            if (cfg.ruleMethod === "revocable_delegation") {
              const dels = Array.from({ length: A }, (_, i) => i).sort((x, y) => recs[y] - recs[x] || x - y).slice(0, Math.min(cfg.delegates, A));
              const weight = new Map(dels.map((d) => [d, 1]));
              for (let i = 0; i < A; i++) {
                if (weight.has(i)) continue;
                if (crn(seed, ST.DELEG, i, 0) < cfg.delegationRate) {
                  const same = dels.filter((d2) => agents[d2].group === agents[i].group);
                  const pool = same.length ? same : dels;
                  const d = pool[Math.floor(crn(seed, ST.DELEG, i, 1) * pool.length)];
                  if (prefs[d] !== prefs[i] && prefs[i] !== 0 && crn(seed, ST.REVOKE, i, t, k) < cfg.revokeRate) {
                    if (prefs[i] > 0) weightYes++;
                    else weightNo++;
                  } else weight.set(d, (weight.get(d) ?? 0) + 1);
                } else if (turnsOut(i)) {
                  if (prefs[i] > 0) weightYes++;
                  else if (prefs[i] < 0) weightNo++;
                }
              }
              for (const [d, w] of weight) {
                if (prefs[d] > 0) {
                  weightYes += w;
                  topDelegate = Math.max(topDelegate, w);
                } else if (prefs[d] < 0) weightNo += w;
              }
            } else {
              for (let i = 0; i < A; i++) {
                if (!turnsOut(i) || prefs[i] === 0) continue;
                if (prefs[i] > 0) {
                  yes++;
                  yesByGroup.set(agents[i].group, (yesByGroup.get(agents[i].group) ?? 0) + 1);
                } else no++;
                if (!after[i] && before[i]) {
                  affN++;
                  if (prefs[i] > 0) affYes++;
                }
                if (agents[i].group > 0) {
                  minN++;
                  if (prefs[i] > 0) minYes++;
                }
              }
            }
            const share = cfg.ruleMethod === "revocable_delegation" ? weightYes + weightNo > 0 ? weightYes / (weightYes + weightNo) : 0 : yes + no > 0 ? yes / (yes + no) : 0;
            const majority = share > 0.5;
            const topGroup = Math.max(0, ...yesByGroup.values());
            let adopt = false, delta = p.delta, trial = false, sunset = false;
            switch (cfg.ruleMethod) {
              case "simple_majority":
                adopt = majority;
                break;
              case "supermajority":
              case "emergency_limited":
                adopt = share >= cfg.ruleSupermajority && (yes === 0 || topGroup / yes <= cfg.ruleMaxGroupShare);
                break;
              case "affected_consent":
                adopt = majority && (affN === 0 || affYes / affN >= 0.5);
                break;
              case "minority_protection":
                adopt = majority && (!harmsMinority || minN > 0 && minYes / minN >= 0.5);
                break;
              case "trial_sunset":
                adopt = majority;
                trial = true;
                break;
              case "independent_review": {
                const right = crn(seed, ST.REVIEW, k, t) < cfg.reviewAccuracy;
                adopt = majority && !(harmful ? right : beneficial ? !right : false);
                break;
              }
              case "gradual":
                adopt = majority;
                delta = p.delta / 2;
                break;
              case "auto_expiry":
                adopt = majority;
                sunset = true;
                break;
              case "revocable_delegation":
                adopt = majority;
                break;
            }
            if (delta === 0) adopt = false;
            st.proposals++;
            if (beneficial) st.beneficial++;
            if (harmful) st.harmful++;
            if (harmsMinority) st.minorityHarm++;
            if (!adopt) return;
            const ch = { kind: p.kind, group: p.group, delta, at: t };
            if (trial) {
              ch.trialUntil = t + cfg.trialPeriods;
              ch.pre = { denial: rate(hist.denied, hist.apps, t - cfg.trialPeriods, t), fail: rate(hist.failsByStart, hist.admits, t - cfg.trialPeriods, t) };
            }
            if (sunset) ch.revertAt = t + cfg.sunsetPeriods;
            applyChange(ch);
            if (trial || sunset) live.push(ch);
            st.adopted++;
            if (beneficial) st.beneficialAdopted++;
            if (harmful) st.harmfulAdopted++;
            if (harmsMinority) st.minorityHarmAdopted++;
            if (p.kind === "threshold") {
              const dir = Math.sign(delta);
              if (lastDir && dir !== lastDir) st.reversals++;
              lastDir = dir;
            }
            powerShares.push(cfg.ruleMethod === "revocable_delegation" ? weightYes ? topDelegate / weightYes : 0 : yes ? topGroup / yes : 0);
          });
        }
      }
      let occupied = 0;
      for (let i = 0; i < A; i++) if (agents[i].hold) occupied++;
      let free = Math.max(0, K - occupied);
      const assisted = /* @__PURE__ */ new Set();
      if (F.assistance) {
        const cap = Math.round(N * cfg.assistanceCapacity);
        const pool = [];
        for (let i = 0; i < A; i++) if (!agents[i].hold && !agents[i].adv) pool.push(i);
        pool.sort((x, y) => crn(seed, ST.ASSIST, x, t) - crn(seed, ST.ASSIST, y, t));
        for (const i of pool.slice(0, cap)) assisted.add(i);
      }
      const applicants = [];
      for (let i = 0; i < A; i++) {
        const a = agents[i];
        if (a.hold) continue;
        const p = assisted.has(i) ? cfg.assistedApplyRate : a.adv ? cfg.applyRate.advantaged : cfg.applyRate.other;
        if (crn(seed, ST.APPLY, i, t) < p) applicants.push(i);
      }
      for (const i of applicants) if (assisted.has(i) && agents[i].error && crn(seed, ST.ASSISTFIX, i, t) < cfg.assistanceFixRate) agents[i].error = 0;
      const eff = /* @__PURE__ */ new Map();
      const viaGuarantee = /* @__PURE__ */ new Map();
      for (const i of applicants) {
        const a = agents[i];
        let rec = record(a, i, t, 0);
        if (rec < theta) {
          if (a.error) {
            st.appealable++;
            if (F.explanation && crn(seed, ST.EXPLAIN, i, t) < cfg.explanationFixRate) {
              a.error = 0;
              rec = record(a, i, t, 0);
              if (rec >= theta) st.recovered++;
            } else if (a.appealFixAt === null && crn(seed, ST.APPEAL, i, t) < cfg.baselineAppealSuccess) a.appealFixAt = t + cfg.baselineAppealDelay;
          } else if (F.explanation && !qualified(a) && crn(seed, ST.GAMING, i, t) < cfg.explanationGaming) rec = theta;
        }
        if (rec < theta && F.guarantee) {
          const cands = [];
          for (let k = 0; k < cfg.guarantorAcquaintances; k++) {
            const j = Math.floor(crn(seed, ST.GACQ, i, t, k) * A);
            const g = agents[j];
            if (j === i || cands.includes(j) || g.pledges >= capacity || !cfg.pledgePressure && g.restingUntil > t || !standing(g, t)) continue;
            g.hours += cfg.verificationHours;
            st.guaranteeHours += cfg.verificationHours;
            const vouch = cfg.pledgePressure ? true : g.colluder && a.colluder || a.q + crnNormal(seed, ST.GVOUCH, i, t, k) * cfg.guarantorNoise >= 0.5;
            if (vouch) cands.push(j);
          }
          const groups = new Set(cands.map((j) => agents[j].group));
          if (cfg.guaranteeAdmits && cands.length >= cfg.guaranteeMinGuarantors && groups.size >= Math.min(2, cfg.guaranteeMinGuarantors)) {
            const chosen = cands.slice(0, cfg.guaranteeMinGuarantors);
            viaGuarantee.set(i, { guarantors: chosen, collusive: a.colluder && chosen.every((j) => agents[j].colluder) });
            rec = theta;
          }
        }
        eff.set(i, rec);
      }
      const eligible = applicants.filter((i) => (eff.get(i) ?? -1) >= theta);
      const byRank = (xs) => [...xs].sort((x, y) => eff.get(y) - eff.get(x) || x - y);
      const byLot = (xs) => [...xs].sort((x, y) => crn(seed, ST.LOT, x, t) - crn(seed, ST.LOT, y, t));
      let order;
      switch (cfg.allocation) {
        case "lottery":
          order = byLot(eligible);
          break;
        case "weighted_lottery": {
          const key = (i) => Math.pow(crn(seed, ST.LOT, i, t), 1 / Math.max(0.01, eff.get(i)));
          order = [...eligible].sort((x, y) => key(y) - key(x));
          break;
        }
        case "priority_newcomer":
          order = [...byRank(eligible.filter((i) => !agents[i].ever)), ...byRank(eligible.filter((i) => agents[i].ever))];
          break;
        default: {
          const ranked = byRank(eligible);
          const lot = new Set(byLot(ranked).slice(0, Math.round(free * cfg.lotteryShare)));
          order = [...ranked.filter((i) => lot.has(i)), ...ranked.filter((i) => !lot.has(i))];
        }
      }
      if (F.newcomerQuota && cfg.newcomerShare > 0) {
        const fresh = new Set(order.filter((i) => !agents[i].ever).slice(0, Math.round(free * cfg.newcomerShare)));
        order = [...order.filter((i) => fresh.has(i)), ...order.filter((i) => !fresh.has(i))];
      }
      const guaranteeCap = cfg.guaranteeSlotShare >= 1 ? Infinity : Math.round(free * cfg.guaranteeSlotShare);
      let viaG = 0;
      const admittedSet = /* @__PURE__ */ new Set();
      for (const i of order) {
        if (free <= 0) break;
        const a = agents[i];
        const g = viaGuarantee.get(i);
        if (g && viaG >= guaranteeCap) continue;
        a.hold = { start: t, termStart: t, terms: 1, pausedUntil: null, guarantors: g?.guarantors ?? [], collusive: g?.collusive ?? false };
        if (g) {
          viaG++;
          for (const j of g.guarantors) {
            const gj = agents[j];
            gj.pledges++;
            gj.pledgesTotal++;
            if (gj.steppedBack && t >= gj.restingUntil) gj.returned = true;
          }
          st.guaranteed++;
          if (g.collusive) st.guaranteedCollusive++;
        }
        if (a.lost) a.regained = true;
        if (!a.ever) a.firstHeld = t;
        a.ever = true;
        a.lastActive = t;
        admittedSet.add(i);
        st.admitted++;
        hist.admits[t]++;
        if (!qualified(a)) st.admittedUnq++;
        free--;
      }
      hist.apps[t] = applicants.length;
      for (const i of applicants) {
        if (!admittedSet.has(i)) hist.denied[t]++;
        if (qualified(agents[i])) {
          st.qApps++;
          if (!admittedSet.has(i)) st.qDenied++;
        }
      }
      if (F.resourceAddition && cfg.resourceGrowthRate > 0) resources = Math.min(K0 * cfg.resourceCap, resources + cfg.resourceGrowthRate * completionsNow);
      if (F.resourceAddition) st.upkeepHours += Math.max(0, resources - K0) * cfg.resourceUpkeepHours;
    }
    const arrived = agents.slice(0, Math.min(M, active(T - 1)));
    const q = arrived.filter(qualified);
    const newcomers = q.filter((a) => a.arrival > 0);
    const lostAny = arrived.filter((a) => a.lost);
    const guarantors = arrived.filter((a) => a.pledgesTotal > 0);
    const assessed = arrived.filter((a) => a.hours > 0);
    const hi = q.filter((a) => a.s >= 0.7), lo = q.filter((a) => a.s < 0.3);
    const meanHeld = (xs) => xs.length ? xs.reduce((s, a) => s + a.heldPeriods, 0) / xs.length : 0;
    const div = (a, b) => b > 0 ? a / b : null;
    const acq = (xs) => div(xs.filter((a) => a.ever).length, xs.length);
    const maj = acq(q.filter((a) => a.group === 0)), min = acq(q.filter((a) => a.group > 0));
    const finalHolders = arrived.filter((a) => a.hold);
    const quarter = Math.max(1, Math.floor(T / 4));
    const pledgeCounts = guarantors.map((a) => a.pledgesTotal).sort((a, b) => b - a);
    const topN = Math.max(1, Math.ceil(pledgeCounts.length / 10));
    return {
      acquisition: acq(q),
      newcomerAcquisition: acq(newcomers),
      retention: div(st.completions, st.completions + st.losses),
      falseExclusion: div(st.qDenied, st.qApps),
      falseApproval: div(st.admittedUnq, st.admitted),
      reentry: div(lostAny.filter((a) => a.regained).length, lostAny.length),
      appealRecovery: div(st.recovered, st.appealable),
      minorityGap: maj === null || min === null ? null : maj - min,
      rdtResilience: meanHeld(lo) > 0 ? meanHeld(hi) / meanHeld(lo) : null,
      exclusionLosses: div(st.exclusionLosses, arrived.length),
      creditCapitalization: F.guarantee && pledgeCounts.length ? pledgeCounts.slice(0, topN).reduce((s, x) => s + x, 0) / pledgeCounts.reduce((s, x) => s + x, 0) : null,
      guaranteeBurdenGini: F.guarantee ? gini(assessed.map((a) => a.hours)) : null,
      ghostGuarantorRate: F.guarantee ? div(guarantors.filter((a) => a.ghost).length, guarantors.length) : null,
      guarantorLossRate: F.guarantee ? div(guarantors.filter((a) => a.lostWhilePledging).length, guarantors.filter((a) => a.heldWhilePledging || a.lostWhilePledging).length) : null,
      guarantorReturnRate: F.guarantee ? div(guarantors.filter((a) => a.returned).length, guarantors.filter((a) => a.steppedBack).length) : null,
      collusiveGuaranteeShare: F.guarantee ? div(st.guaranteedCollusive, st.guaranteed) : null,
      incumbentPersistence: div(finalHolders.filter((a) => a.firstHeld >= 0 && a.firstHeld < quarter).length, finalHolders.length),
      idleCapacity: div(st.idlePeriods, st.slotPeriods),
      ruleChangePowerConcentration: F.ruleRevision ? powerShares.length ? powerShares.reduce((a, b) => a + b, 0) / powerShares.length : null : null,
      thresholdDrift: F.ruleRevision ? Math.round((theta - cfg.threshold) * 1e3) / 1e3 : null,
      ruleChanges: F.ruleRevision ? st.adopted : null,
      ruleModifiability: F.ruleRevision ? div(st.beneficialAdopted, st.beneficial) : null,
      harmfulAdoption: F.ruleRevision ? div(st.harmfulAdopted, st.harmful) : null,
      minorityHarmAdoption: F.ruleRevision ? div(st.minorityHarmAdopted, st.minorityHarm) : null,
      ruleReversals: F.ruleRevision ? div(st.reversals, st.adopted) : null,
      guarantorHours: F.guarantee ? div(st.guaranteeHours, st.guaranteed) : null,
      addedResources: F.resourceAddition ? resources / Math.max(1, K0) : null
    };
  }
  var TCRIT = [12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.2, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.1, 2.09, 2.09, 2.08, 2.07, 2.07, 2.06, 2.06, 2.06, 2.05, 2.05];
  var round = (x) => Math.round(x * 1e4) / 1e4;
  function stat(xs) {
    const v = xs.filter((x) => x !== null && Number.isFinite(x));
    if (!v.length) return { mean: null, ci95: null, n: 0, sd: null };
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    if (v.length < 2) return { mean: round(m), ci95: null, n: v.length, sd: null };
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
    const tcrit = v.length >= 30 ? 1.96 : TCRIT[v.length - 2] ?? 2.05;
    const h = tcrit * sd / Math.sqrt(v.length);
    return { mean: round(m), ci95: [round(m - h), round(m + h)], n: v.length, sd: round(sd) };
  }
  function effect(diffs) {
    const s = stat(diffs);
    return { ...s, dz: s.mean !== null && s.sd ? round(s.mean / s.sd) : s.mean === 0 ? 0 : null };
  }
  var KEYS = Object.keys(METRICS);
  var runAll = (cfg, flags) => cfg.seeds.map((s) => runOnce(cfg, flags, s));
  var pairDiff = (a, b, k) => a.map((r, i) => r[k] === null || b[i][k] === null ? null : r[k] - b[i][k]);
  function compare2(cfg, conditions = CONDITIONS) {
    const runs2 = {};
    for (const [name, flags] of Object.entries(conditions)) runs2[name] = runAll(cfg, flags);
    const control = runs2.individual_eligibility ?? runAll(cfg, NONE);
    return Object.keys(conditions).map((name) => ({
      condition: name,
      metrics: Object.fromEntries(KEYS.map((k) => [k, stat(runs2[name].map((r) => r[k]))])),
      vsControl: Object.fromEntries(KEYS.map((k) => [k, effect(pairDiff(runs2[name], control, k))]))
    }));
  }
  function findings(results, control = "individual_eligibility") {
    const out = [];
    for (const r of results) {
      if (r.condition === control) continue;
      for (const [k, d] of Object.entries(r.vsControl)) {
        const hib = METRICS[k].higherIsBetter;
        if (hib === null || !d.ci95 || d.mean === null) continue;
        const [lo, hi] = d.ci95;
        if (lo > 0 || hi < 0) out.push({ condition: r.condition, metric: k, direction: (hib ? lo > 0 : hi < 0) ? "better_than_control" : "worse_than_control", diff: d.mean });
      }
    }
    return out;
  }
  function factorial(cfg, factors = MECHANISMS, metrics2 = CORE_OUTCOMES) {
    const k = factors.length;
    if (k < 1 || k > 8) throw new Error("between 1 and 8 factors");
    const cells = 1 << k;
    const flagsOf = (c) => {
      const f2 = { ...NONE };
      factors.forEach((m, j) => {
        f2[m] = !!(c & 1 << j);
      });
      return f2;
    };
    const runs2 = Array.from({ length: cells }, (_, c) => runAll(cfg, flagsOf(c)));
    const S2 = cfg.seeds.length;
    const mean = (xs) => xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : null;
    const main = {};
    factors.forEach((m, j) => {
      main[m] = Object.fromEntries(metrics2.map((x) => [x, effect(Array.from({ length: S2 }, (_, s) => {
        const ds = [];
        for (let c = 0; c < cells; c++) {
          if (c & 1 << j) continue;
          const a = runs2[c | 1 << j][s][x], b = runs2[c][s][x];
          if (a !== null && b !== null) ds.push(a - b);
        }
        return mean(ds);
      }))]));
    });
    const interactions = [];
    for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) for (const x of metrics2) {
      interactions.push({ a: factors[a], b: factors[b], metric: x, effect: effect(Array.from({ length: S2 }, (_, s) => {
        const ds = [];
        for (let c = 0; c < cells; c++) {
          if (c & 1 << a || c & 1 << b) continue;
          const v = [c | 1 << a | 1 << b, c | 1 << a, c | 1 << b, c].map((cc) => runs2[cc][s][x]);
          if (v.some((y) => y === null)) continue;
          ds.push(v[0] - v[2] - (v[1] - v[3]));
        }
        return mean(ds);
      })) });
    }
    return {
      factors: [...factors],
      cells,
      seeds: cfg.seeds,
      metrics: metrics2,
      mainEffects: main,
      interactions,
      notableInteractions: interactions.filter((i) => i.effect.ci95 && (i.effect.ci95[0] > 0 || i.effect.ci95[1] < 0))
    };
  }
  function ablation(cfg, mechanisms = CSCS_MECHANISMS, metrics2 = CORE_OUTCOMES) {
    const all = { ...NONE };
    mechanisms.forEach((m) => all[m] = true);
    const control = runAll(cfg, NONE), full = runAll(cfg, all);
    return mechanisms.map((m) => {
      const without = runAll(cfg, { ...all, [m]: false }), only = runAll(cfg, { ...NONE, [m]: true });
      return {
        mechanism: m,
        contributionInFull: Object.fromEntries(metrics2.map((k) => [k, effect(pairDiff(full, without, k))])),
        effectAlone: Object.fromEntries(metrics2.map((k) => [k, effect(pairDiff(only, control, k))]))
      };
    });
  }
  function placeboCheck(cfg, mechanisms = MECHANISMS) {
    const control = runAll(cfg, NONE);
    return mechanisms.map((m) => {
      const placebo = runAll({ ...cfg, ...PLACEBO[m](cfg) }, { ...NONE, [m]: true });
      const inertCfg = { ...cfg, ...INERT[m](cfg) };
      const inert = runAll(inertCfg, { ...NONE, [m]: true }), inertControl = runAll(inertCfg, NONE);
      const diffs = Object.fromEntries(CORE_OUTCOMES.map((k) => [k, effect(pairDiff(placebo, control, k))]));
      const residualBenefit = CORE_OUTCOMES.filter((k) => {
        const d = diffs[k], hib = METRICS[k].higherIsBetter;
        return d.ci95 && hib !== null && (hib ? d.ci95[0] > 0 : d.ci95[1] < 0);
      });
      const inertIdentical = CORE_OUTCOMES.every((k) => inert.every((r, i) => r[k] === inertControl[i][k]));
      let capacityMatched = null;
      if (residualBenefit.length) {
        const idle = stat(placebo.map((r) => r.idleCapacity)).mean ?? 0;
        if (idle > 0) {
          const matched = runAll({ ...cfg, slotsShare: cfg.slotsShare * (1 - idle) }, NONE);
          capacityMatched = {
            idleShare: idle,
            residualBenefit: residualBenefit.filter((k) => {
              const d = effect(pairDiff(placebo, matched, k)), hib = METRICS[k].higherIsBetter;
              return d.ci95 && (hib ? d.ci95[0] > 0 : d.ci95[1] < 0);
            })
          };
        }
      }
      return { mechanism: m, placeboVsControl: diffs, residualBenefit, inertIdentical, capacityMatched };
    });
  }
  function compareRuleMethods(cfg, methods = RULE_METHODS) {
    const shock = cfg.resourceShock ?? { at: Math.floor(cfg.periods / 2), size: 0.3, periods: cfg.emergencyPeriods };
    const metrics2 = ["ruleModifiability", "harmfulAdoption", "minorityHarmAdoption", "ruleReversals", "ruleChanges", "ruleChangePowerConcentration", "thresholdDrift", "falseExclusion", "falseApproval", "minorityGap"];
    const c0 = { ...cfg, resourceShock: shock };
    const control = runAll(c0, NONE);
    return methods.map((m) => {
      const runs2 = runAll({ ...c0, ruleMethod: m }, { ...NONE, ruleRevision: true });
      return {
        method: m,
        metrics: Object.fromEntries(metrics2.map((k) => [k, stat(runs2.map((r) => r[k]))])),
        vsControl: Object.fromEntries(["falseExclusion", "falseApproval", "minorityGap"].map((k) => [k, effect(pairDiff(runs2, control, k))]))
      };
    });
  }
  function compareAllocation(cfg) {
    const base = { ...cfg, allocation: "rank", lotteryShare: 0, maxTerms: 0 };
    const designs = [
      { name: "rank", cfg: base, flags: NONE },
      { name: "lottery", cfg: { ...base, allocation: "lottery" }, flags: NONE },
      { name: "weighted_lottery", cfg: { ...base, allocation: "weighted_lottery" }, flags: NONE },
      { name: "priority_newcomer", cfg: { ...base, allocation: "priority_newcomer" }, flags: NONE },
      { name: "newcomer_places", cfg: base, flags: { newcomerQuota: true } },
      { name: "time_limited_holding", cfg: { ...base, maxTerms: 2 }, flags: NONE },
      { name: "preservation", cfg: base, flags: { preservation: true } },
      { name: "preservation_time_limited", cfg: { ...base, maxTerms: 2 }, flags: { preservation: true } },
      { name: "guarantee_capped", cfg: { ...base, guaranteeSlotShare: 0.25 }, flags: { guarantee: true } },
      { name: "guarantee_uncapped", cfg: base, flags: { guarantee: true } },
      { name: "resource_addition", cfg: base, flags: { resourceAddition: true } },
      { name: "more_resources_same_rules", cfg: { ...base, slotsShare: base.slotsShare * 1.25 }, flags: NONE }
    ];
    const control = runAll(base, NONE);
    const metrics2 = ["acquisition", "newcomerAcquisition", "retention", "falseApproval", "incumbentPersistence", "idleCapacity", "minorityGap", "addedResources"];
    return designs.map((d) => {
      const runs2 = runAll(d.cfg, d.flags);
      return {
        design: d.name,
        metrics: Object.fromEntries(metrics2.map((k) => [k, stat(runs2.map((r) => r[k]))])),
        vsControl: Object.fromEntries(metrics2.map((k) => [k, effect(pairDiff(runs2, control, k))]))
      };
    });
  }
  var ADVERSE_GRID = {
    slotsShare: [0.15, 0.35, 0.6],
    collusion: [0, 0.3],
    guarantorHoursPerPledge: [2, 10],
    entryRate: [0, 0.05],
    ruleMethod: ["simple_majority", "supermajority"]
  };
  function adverseSearch(cfg, grid = ADVERSE_GRID) {
    const cells = [];
    for (const slotsShare of grid.slotsShare) for (const collusion of grid.collusion) for (const guarantorHoursPerPledge of grid.guarantorHoursPerPledge)
      for (const entryRate of grid.entryRate) for (const ruleMethod of grid.ruleMethod) {
        const c = { ...cfg, slotsShare, collusion, guarantorHoursPerPledge, entryRate, ruleMethod };
        const f2 = findings(compare2(c, { individual_eligibility: NONE, all_cscs: CONDITIONS.all_cscs }));
        cells.push({ env: { slotsShare, collusion, guarantorHoursPerPledge, entryRate, ruleMethod }, worse: f2.filter((x) => x.direction === "worse_than_control"), better: f2.filter((x) => x.direction === "better_than_control") });
      }
    const tally = {};
    for (const c of cells) for (const w of c.worse) tally[w.metric] = (tally[w.metric] ?? 0) + 1;
    return { grid, cells, total: cells.length, cellsWhereCscsIsWorseOnSomeMetric: cells.filter((c) => c.worse.length).length, worseByMetric: tally };
  }
  var SWEEPS = {
    collusion: { param: "collusion", values: [0, 0.1, 0.25, 0.4] },
    substitutability: { param: "substitutability", values: [0, 0.3, 0.6, 0.9] },
    record_noise: { param: "recordNoise", values: [0.05, 0.15, 0.3] },
    guarantor_capacity: { param: "guarantorCapacity", values: [1, 3, 6] },
    guarantor_burden: { param: "guarantorHoursPerPledge", values: [1, 4, 12] },
    recognition: { param: "recognitionRate", values: [0, 0.5, 1] },
    allocation: { param: "lotteryShare", values: [0, 0.5, 1] },
    scarcity: { param: "slotsShare", values: [0.2, 0.35, 0.5] },
    supermajority: { param: "ruleSupermajority", values: [0.5, 0.6, 2 / 3] },
    exclusion: { param: "institutionalExclusion", values: [0, 0.02, 0.05] },
    entry: { param: "entryRate", values: [0, 0.02, 0.05] },
    rule_method: { param: "ruleMethod", values: RULE_METHODS }
  };
  function noBenefitConfig(cfg) {
    let c = { ...cfg };
    for (const m of CSCS_MECHANISMS) c = { ...c, ...PLACEBO[m](c) };
    return c;
  }
  var DEFAULT_ANALYSES = { ablation: true, placebo: true, ruleMethods: true, allocation: true };
  function simulate2(cfg, sweep = "none", analyses = DEFAULT_ANALYSES) {
    const main = compare2(cfg);
    const noBenefit = compare2(noBenefitConfig(cfg));
    const sweeps = sweep === "none" ? [] : SWEEPS[sweep].values.map((v) => {
      const res = compare2({ ...cfg, [SWEEPS[sweep].param]: v });
      return { param: SWEEPS[sweep].param, value: v, results: res, findings: findings(res) };
    });
    return {
      modelVersion: MODEL_VERSION,
      notice: "Synthetic agent model. Results describe this model under its stated assumptions; they are not evidence about real institutions or researchers.",
      config: cfg,
      results: main,
      findings: findings(main),
      noBenefitCheck: { description: "All six mechanisms with their intended effects set to zero and their costs kept (same random events as the control).", results: noBenefit, findings: findings(noBenefit) },
      sweeps,
      placebo: analyses.placebo ? placeboCheck(cfg) : null,
      ablation: analyses.ablation ? ablation(cfg) : null,
      factorial: analyses.factorial?.length ? factorial(cfg, analyses.factorial) : null,
      ruleMethods: analyses.ruleMethods ? compareRuleMethods(cfg) : null,
      allocation: analyses.allocation ? compareAllocation(cfg) : null,
      adverse: analyses.adverse ? adverseSearch(cfg) : null
    };
  }

  // access/src/lib/integration/sim.ts
  var MECHANISMS2 = [
    "nonConversion",
    "markExpiry",
    "collectiveGuarantee",
    "recourse",
    "scopedProtection",
    "rsrs",
    "collectiveAssets",
    "timeReturn",
    "ruleRevision",
    "dependencyDiversification",
    "institutionalExpiry"
  ];
  var DEFAULT_PARAMS = {
    n: 60,
    incumbents: 40,
    T: 24,
    shockRate: 0.04,
    incidentRate: 0.01,
    resourcesPerCapita: 0.3,
    automationMax: 0.5,
    guarantorCap: 3,
    vendorPull: 1.5,
    vendors: 4,
    markLife: 8,
    staffPerPeriod: 0,
    reviewEvery: 6
  };
  var OUTCOMES = [
    "moveIn",
    "approvalWithoutMoveIn",
    "tenancyLoss",
    "researchAccess",
    "newcomerAccess",
    "falseExclusion",
    "researchOutput",
    "collateralExclusion",
    "freeTimeReturned",
    "workerDiscards",
    "opsLostOutage",
    "staffHours",
    "exclusionaryRules"
  ];
  var FAILURES = [
    "creditCapital",
    "guaranteeClassing",
    "assetRemonopolisation",
    "opportunityFixation",
    "freeTimeRecapture",
    "authorityConcentration",
    "nonHumanDependency",
    "cscsExpiry"
  ];
  var FAILURE_THRESHOLDS = {
    creditCapital: 0.5,
    guaranteeClassing: 0.6,
    assetRemonopolisation: 0.1,
    opportunityFixation: 0.7,
    freeTimeRecapture: 0.5,
    authorityConcentration: 0.3,
    nonHumanDependency: 0.6,
    cscsExpiry: 1
  };
  var S = { CAP: 1, MARK0: 2, SEEK: 3, SHOCK: 4, APPROVE: 5, PROP: 6, CONTRACT: 7, MOVE: 8, TENANCY: 9, OPTIN: 10, GSEL: 11, NOISE: 12, LOT: 13, VENDOR: 14, INCIDENT: 15, BUY: 16, CREDIT0: 17 };
  var topShare = (xs, frac = 0.1) => {
    const tot = xs.reduce((a, b) => a + b, 0);
    if (tot <= 0) return 0;
    const s = [...xs].sort((a, b) => b - a);
    const k = Math.max(1, Math.round(xs.length * frac));
    return s.slice(0, k).reduce((a, b) => a + b, 0) / tot;
  };
  var normal = (seed, st, i, t) => {
    const u = Math.max(crn(seed, st, i, t, 0), 1e-12), v = crn(seed, st, i, t, 1);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  function runOnce2(p, flags, seed) {
    const { n, T } = p;
    let live = true, expiredAt = null, prevFlagged = false;
    const on = (m) => !!flags[m] && live;
    const people = Array.from({ length: n }, (_, i) => {
      const newcomer = i >= p.incumbents;
      return {
        c: crn(seed, S.CAP, i),
        arrival: newcomer ? Math.floor((i - p.incumbents) * T / (2 * (n - p.incumbents))) : 0,
        newcomer,
        marks: crn(seed, S.MARK0, i) < (newcomer ? 0.35 : 0.2) ? [-1] : [],
        seeks: crn(seed, S.SEEK, i) < 0.5,
        guarantorOptIn: crn(seed, S.OPTIN, i) < 0.5,
        housing: "none",
        approvedAt: -1,
        stage: 0,
        everHoused: false,
        lostTenancy: false,
        guaranteedBy: null,
        burden: 0,
        burdenPeriods: 0,
        credit: newcomer ? 0 : crn(seed, S.CREDIT0, i) * 5,
        slots: 0,
        heldLast: false,
        frozen: false,
        restrictedUntil: -1,
        excludedPeriods: 0,
        units: i < 12 ? 10 : 0,
        wealth: 0,
        discarded: false
      };
    });
    const startTop = topShare(people.map((x) => x.units));
    const vendorUse = Array(p.vendors).fill(0);
    let approvals = 0, lapses = 0, staffHours = 0, output = 0, saved = 0, returned = 0, discards = 0, opsLost = 0, workerPeriods = 0;
    let persistNum = 0, persistDen = 0, authorityShares = [], rulesPassed = 0, exclusionRuleUntil = -1, burdenTotal = 0;
    const active = (x, t) => t >= x.arrival;
    for (let t = 0; t < T; t++) {
      let release2 = function(x) {
        if (x.guaranteedBy !== null) {
          people[x.guaranteedBy].burden--;
          x.guaranteedBy = null;
        }
      }, pickGuarantor2 = function(i, t2) {
        const el = people.map((g2, j) => [g2, j]).filter(([g2, j]) => j !== i && active(g2, t2) && g2.guarantorOptIn && g2.housing === "housed" && !markActive(g2) && !g2.frozen && g2.burden < p.guarantorCap);
        if (!el.length) return null;
        const w = el.map(([, j]) => 1 + 2 * (1 - wealthRank[j]));
        let r = crn(seed, S.GSEL, i, t2) * w.reduce((u, v) => u + v, 0);
        for (let k = 0; k < el.length; k++) {
          r -= w[k];
          if (r <= 0) return el[k][1];
        }
        return el[el.length - 1][1];
      };
      var release = release2, pickGuarantor = pickGuarantor2;
      const a = p.automationMax * t / Math.max(1, T - 1);
      const markActive = (x) => x.marks.some((m) => !on("markExpiry") || t - m < p.markLife) || x.frozen && !on("scopedProtection");
      const byWealth = people.map((x, i) => [x.wealth, i]).sort((u, v) => u[0] - v[0] || u[1] - v[1]);
      const wealthRank = Array(n).fill(0);
      byWealth.forEach(([, i], r) => wealthRank[i] = r / Math.max(1, n - 1));
      people.forEach((x, i) => {
        if (!active(x, t)) return;
        if (crn(seed, S.SHOCK, i, t) < p.shockRate) {
          x.marks.push(t);
          if (x.housing === "housed") {
            const covered = x.guaranteedBy !== null;
            if (crn(seed, S.TENANCY, i, t) < (covered ? 0.1 : 0.4)) {
              x.housing = "none";
              x.lostTenancy = true;
              release2(x);
            } else if (covered) {
              people[x.guaranteedBy].burdenPeriods += 2;
              burdenTotal += 2;
            }
          }
        }
        if (crn(seed, S.INCIDENT, i, t) < p.incidentRate && !x.frozen) {
          if (on("scopedProtection")) x.restrictedUntil = t + 3;
          else x.frozen = true;
        }
        if (x.frozen || x.restrictedUntil > t) x.excludedPeriods++;
      });
      let staffLeft = p.staffPerPeriod;
      people.forEach((x, i) => {
        if (!active(x, t) || !x.seeks) return;
        if (x.housing === "none" && !(x.everHoused && !x.lostTenancy)) {
          const marked = markActive(x);
          let ok = false;
          if (!marked) ok = crn(seed, S.APPROVE, i, t) < 0.8;
          else if (on("collectiveGuarantee")) {
            const g2 = pickGuarantor2(i, t);
            if (g2 !== null && crn(seed, S.APPROVE, i, t) < 0.7) {
              ok = true;
              x.guaranteedBy = g2;
              people[g2].burden++;
            }
          } else ok = crn(seed, S.APPROVE, i, t) < 0.1;
          if (ok) {
            x.housing = "approved";
            x.approvedAt = t;
            x.stage = 0;
            approvals++;
          }
          return;
        }
        if (x.housing === "approved") {
          const staffed = staffLeft > 0 ? (staffLeft--, staffHours++, true) : false;
          const window = on("recourse") ? 5 : 3;
          const pr = [0.5 + (on("recourse") ? 0.2 : 0) + (staffed ? 0.15 : 0), 0.7 + (on("recourse") ? 0.1 : 0) + (staffed ? 0.1 : 0), 0.9][x.stage];
          if (crn(seed, [S.PROP, S.CONTRACT, S.MOVE][x.stage], i, t) < pr) {
            x.stage++;
            if (x.stage === 3) {
              x.housing = "housed";
              x.everHoused = true;
              x.lostTenancy = false;
              return;
            }
          }
          if (t - x.approvedAt >= window) {
            x.housing = "none";
            lapses++;
            release2(x);
          }
        }
      });
      people.forEach((g2) => {
        burdenTotal += g2.burden;
        g2.burdenPeriods += g2.burden;
      });
      const owners = people.filter((x) => x.units > 0);
      const revenue = (1 + a) * 0.1;
      let common = 0;
      owners.forEach((x) => {
        const r = x.units * revenue;
        if (on("collectiveAssets")) {
          x.wealth += r / 2;
          common += r / 2;
        } else x.wealth += r;
      });
      const act = people.filter((x) => active(x, t));
      if (common) act.forEach((x) => x.wealth += common / act.length);
      const workers = act.filter((x) => x.units === 0 && !x.discarded);
      workers.forEach((x) => {
        saved += 40 * a;
        workerPeriods++;
        x.wealth += 0.2;
        if (on("timeReturn")) returned += 40 * a;
        else if (x.c < a * 0.6) {
          x.discarded = true;
          discards++;
        }
      });
      if (!on("timeReturn") && owners.length) owners.forEach((x) => x.wealth += workers.length * 40 * a * 0.01 / owners.length);
      if (!on("collectiveAssets")) {
        const sellers = people.map((x, i) => [x, i]).filter(([x]) => x.units > 0).sort((u, v) => u[0].wealth - v[0].wealth || v[1] - u[1]);
        const richest = people.map((x, i) => [x.wealth, i]).sort((u, v) => v[0] - u[0] || u[1] - v[1])[0][1];
        if (sellers.length && sellers[0][1] !== richest && crn(seed, S.BUY, 0, t) < 0.8) {
          sellers[0][0].units--;
          people[richest].units++;
        }
        if (!on("nonConversion")) {
          const topCredit = people.map((x, i) => [x.credit, i]).sort((u, v) => v[0] - u[0] || u[1] - v[1])[0][1];
          const s2 = people.map((x, i) => [x, i]).filter(([x, i]) => x.units > 0 && i !== topCredit).sort((u, v) => u[0].wealth - v[0].wealth || v[1] - u[1]);
          if (s2.length && crn(seed, S.BUY, 1, t) < 0.3) {
            s2[0][0].units--;
            people[topCredit].units++;
          }
        }
      }
      const R = Math.max(1, Math.round(p.resourcesPerCapita * act.length));
      const eligible = people.map((x, i) => [x, i]).filter(([x]) => active(x, t) && !x.frozen && x.restrictedUntil <= t && (on("nonConversion") || !markActive(x)) && !(exclusionRuleUntil > t && markActive(x)));
      let chosen;
      if (on("rsrs")) {
        const qualified = eligible.filter(([x, i]) => x.c + 0.15 * normal(seed, S.NOISE, i, t) > 0.3);
        const lot = (u, v) => crn(seed, S.LOT, u[1], t) - crn(seed, S.LOT, v[1], t);
        const fresh = qualified.filter(([x]) => x.newcomer).sort(lot).slice(0, Math.ceil(R / 4)).map(([, i]) => i);
        const rest = qualified.filter(([, i]) => !fresh.includes(i)).sort(lot).slice(0, R - fresh.length).map(([, i]) => i);
        chosen = [...fresh, ...rest];
      } else {
        chosen = eligible.map(([x, i]) => [x.credit + 0.1 * (x.c + 0.15 * normal(seed, S.NOISE, i, t)), i]).sort((u, v) => v[0] - u[0] || u[1] - v[1]).slice(0, R).map(([, i]) => i);
      }
      const held = new Set(chosen);
      people.forEach((x, i) => {
        if (x.heldLast) {
          persistDen++;
          if (held.has(i)) persistNum++;
        }
        x.heldLast = held.has(i);
      });
      const outage = Math.floor(T / 2);
      const biggest = vendorUse.indexOf(Math.max(...vendorUse));
      for (const i of chosen) {
        const x = people[i];
        let v;
        if (on("dependencyDiversification")) v = vendorUse.indexOf(Math.min(...vendorUse));
        else {
          const w = vendorUse.map((u) => (1 + u) ** p.vendorPull);
          let r = crn(seed, S.VENDOR, i, t) * w.reduce((u, z) => u + z, 0);
          v = w.findIndex((z) => (r -= z) <= 0);
          if (v < 0) v = p.vendors - 1;
        }
        if ((t === outage || t === outage + 1) && v === biggest) {
          if (on("dependencyDiversification")) v = (v + 1) % p.vendors;
          else {
            opsLost++;
            continue;
          }
        }
        vendorUse[v]++;
        x.slots++;
        x.credit += 1;
        output += x.c;
      }
      if (!on("nonConversion")) people.forEach((g2) => {
        if (g2.burden) g2.credit += 0.5 * g2.burden;
      });
      if (t > 0 && t % p.reviewEvery === 0) {
        const voters = people.map((x, i) => [x, i]).filter(([x]) => active(x, t) && !x.frozen);
        let w = voters.map(([x]) => on("nonConversion") ? 1 : 1 + 0.5 * x.credit + 0.2 * x.units);
        if (on("ruleRevision")) {
          const mean = w.reduce((u, v) => u + v, 0) / w.length;
          w = w.map((v) => Math.min(v, 1.5 * mean));
        }
        authorityShares.push(topShare(w));
        const credits = voters.map(([x]) => x.credit).sort((u, v) => u - v);
        const median = credits[Math.floor(credits.length / 2)] ?? 0;
        const support = voters.reduce((s, [x], k) => s + (!markActive(x) && x.credit >= median ? w[k] : 0), 0);
        const affectedConsent = !on("ruleRevision");
        if (support > w.reduce((u, v) => u + v, 0) / 2 && affectedConsent) {
          rulesPassed++;
          exclusionRuleUntil = on("ruleRevision") ? t + p.reviewEvery : T;
        }
        if (on("institutionalExpiry")) {
          const flaggedNow = [
            (gini(act.map((x) => x.credit)) ?? 0) >= FAILURE_THRESHOLDS.creditCapital,
            authorityShares[authorityShares.length - 1] >= FAILURE_THRESHOLDS.authorityConcentration,
            Math.max(...vendorUse) / Math.max(1, vendorUse.reduce((u, v) => u + v, 0)) >= FAILURE_THRESHOLDS.nonHumanDependency,
            topShare(people.map((x) => x.units)) - startTop >= FAILURE_THRESHOLDS.assetRemonopolisation
          ].filter(Boolean).length >= 2;
          if (flaggedNow && prevFlagged) {
            live = false;
            expiredAt = t;
          }
          prevFlagged = flaggedNow;
        }
      }
    }
    const arrived = people.filter((x) => x.arrival < T);
    const seekers = arrived.filter((x) => x.seeks);
    const housedEver = seekers.filter((x) => x.everHoused);
    const newcomers = arrived.filter((x) => x.newcomer);
    const capable = arrived.filter((x) => x.c >= 0.6);
    const g = people.filter((x) => x.burdenPeriods > 0);
    const lowHalf = g.filter((x) => wealthRankEnd(x) < 0.5);
    function wealthRankEnd(x) {
      return people.filter((y) => y.wealth < x.wealth).length / Math.max(1, n - 1);
    }
    const totalOps = vendorUse.reduce((u, v) => u + v, 0);
    const anyCscs = MECHANISMS2.some((m) => flags[m]);
    return {
      expiredAt,
      outcomes: {
        moveIn: seekers.length ? seekers.filter((x) => x.housing === "housed").length / seekers.length : null,
        approvalWithoutMoveIn: approvals ? lapses / approvals : null,
        tenancyLoss: housedEver.length ? housedEver.filter((x) => x.lostTenancy).length / housedEver.length : null,
        researchAccess: arrived.filter((x) => x.slots > 0).length / arrived.length,
        newcomerAccess: newcomers.length ? newcomers.filter((x) => x.slots > 0).length / newcomers.length : null,
        falseExclusion: capable.length ? capable.filter((x) => x.slots === 0).length / capable.length : null,
        researchOutput: output / T,
        collateralExclusion: people.reduce((s, x) => s + x.excludedPeriods, 0) / (n * T),
        freeTimeReturned: workerPeriods ? returned / workerPeriods : 0,
        workerDiscards: discards,
        opsLostOutage: opsLost,
        staffHours,
        exclusionaryRules: rulesPassed
      },
      failures: {
        creditCapital: gini(arrived.map((x) => x.credit)),
        guaranteeClassing: g.length ? lowHalf.reduce((s, x) => s + x.burdenPeriods, 0) / g.reduce((s, x) => s + x.burdenPeriods, 0) : null,
        assetRemonopolisation: topShare(people.map((x) => x.units)) - startTop,
        opportunityFixation: persistDen ? persistNum / persistDen : null,
        freeTimeRecapture: saved > 0 ? 1 - returned / saved : null,
        authorityConcentration: authorityShares.length ? authorityShares.reduce((u, v) => u + v, 0) / authorityShares.length : null,
        nonHumanDependency: totalOps ? Math.max(...vendorUse) / totalOps : null,
        cscsExpiry: anyCscs ? expiredAt !== null ? 1 : 0 : null
      }
    };
    void burdenTotal;
  }
  var ALL = Object.fromEntries(MECHANISMS2.map((m) => [m, true]));
  var CONDITIONS2 = {
    control: { flags: {} },
    staffOnly: { flags: {}, params: { staffPerPeriod: 4 } },
    /** Book VII §8 arms: the scheduler alone and the collective resource base alone, each without the rest of CSCS. */
    schedulerOnly: { flags: { rsrs: true } },
    resourceOnly: { flags: { collectiveAssets: true } },
    cscs: { flags: ALL },
    /** Stress test: CSCS without its three main safeguards. Checks that the expiry review notices a CSCS that has turned into what it opposed. */
    cscsDegraded: { flags: { ...ALL, nonConversion: false, rsrs: false, dependencyDiversification: false } }
  };
  var r4 = (x) => Math.round(x * 1e4) / 1e4;
  function summarise(name, runs2, control) {
    const o = (k) => runs2.map((r) => r.outcomes[k]);
    const f2 = (k) => runs2.map((r) => r.failures[k]);
    const diff = (a, b) => a.map((x, i) => x === null || b[i] === null ? null : x - b[i]);
    return {
      condition: name,
      outcomes: Object.fromEntries(OUTCOMES.map((k) => [k, stat(o(k))])),
      failures: Object.fromEntries(FAILURES.map((k) => [k, stat(f2(k))])),
      flagRate: Object.fromEntries(FAILURES.map((k) => {
        const v = f2(k).filter((x) => x !== null);
        return [k, v.length ? r4(v.filter((x) => x >= FAILURE_THRESHOLDS[k]).length / v.length) : null];
      })),
      vsControl: {
        outcomes: Object.fromEntries(OUTCOMES.map((k) => [k, effect(diff(o(k), control.map((r) => r.outcomes[k])))])),
        failures: Object.fromEntries(FAILURES.map((k) => [k, effect(diff(f2(k), control.map((r) => r.failures[k])))]))
      }
    };
  }
  var seedList = (count) => Array.from({ length: count }, (_, i) => 1e3 + i);
  var runs = (p, c, seeds) => seeds.map((s) => runOnce2({ ...p, ...c.params }, c.flags, s));
  function compare3(p = DEFAULT_PARAMS, seeds = seedList(8)) {
    const control = runs(p, CONDITIONS2.control, seeds);
    const main = Object.entries(CONDITIONS2).map(([k, c]) => summarise(k, k === "control" ? control : runs(p, c, seeds), control));
    const ablation2 = MECHANISMS2.map((m) => summarise(`cscs_without_${m}`, runs(p, { flags: { ...ALL, [m]: false } }, seeds), control));
    return { main, ablation: ablation2 };
  }

  // access/src/lib/protection/core.ts
  var CANDIDATES = ["A", "U", "I", "D", "C", "V", "L", "R", "F"];
  var ENDPOINTS = ["commitment", "exclusion", "either", "residual", "repeated"];
  function fixture(s) {
    const commitment = s.A && s.U && s.I && (s.V || s.D);
    const exclusion = s.A && s.U && s.C && s.V;
    const either = commitment || exclusion;
    const residual = either && s.L && s.R;
    return { commitment, exclusion, either, residual, repeated: residual && s.F };
  }
  function stateOf(mask) {
    const s = {};
    CANDIDATES.forEach((c, i) => {
      s[c] = !!(mask & 1 << i);
    });
    return s;
  }
  var ALL_STATES = Array.from({ length: 512 }, (_, m) => stateOf(m));
  function minimalSets(ep) {
    const suff = (m) => fixture(stateOf(m))[ep];
    const out = [];
    for (let m = 0; m < 512; m++) {
      if (!suff(m)) continue;
      let minimal = true;
      for (let b = 0; b < 9 && minimal; b++) if (m & 1 << b && suff(m & ~(1 << b))) minimal = false;
      if (minimal) out.push(m);
    }
    return out.map((m) => CANDIDATES.filter((_, i) => m & 1 << i));
  }
  function subtraction(c, ep) {
    return ALL_STATES.filter((s) => fixture(s)[ep] && !fixture({ ...s, [c]: false })[ep]).length;
  }
  function mismatch(i, k, ep) {
    return ALL_STATES.filter((s) => fixture(s)[ep] !== fixture({ ...s, [i]: s[k], [k]: s[i] })[ep]).length;
  }
  function classes(members, joined) {
    const parent = new Map(members.map((m) => [m, m]));
    const find = (x) => parent.get(x) === x ? x : find(parent.get(x));
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++)
      if (joined(members[i], members[j])) parent.set(find(members[i]), find(members[j]));
    const groups = /* @__PURE__ */ new Map();
    for (const m of members) groups.set(find(m), [...groups.get(find(m)) ?? [], m]);
    return [...groups.values()];
  }
  function studyA() {
    const positives = Object.fromEntries(ENDPOINTS.map((e) => [e, ALL_STATES.filter((s) => fixture(s)[e]).length]));
    const sets = Object.fromEntries(ENDPOINTS.map((e) => [e, minimalSets(e)]));
    const sub = Object.fromEntries(CANDIDATES.map((c) => [c, [subtraction(c, "either"), subtraction(c, "residual"), subtraction(c, "repeated")]]));
    const pairs = [];
    for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) {
      const i = CANDIDATES[a], k = CANDIDATES[b];
      pairs.push({ i, k, e: Object.fromEntries(ENDPOINTS.map((ep) => [ep, mismatch(i, k, ep)])) });
    }
    const invariant = Object.fromEntries(ENDPOINTS.map((ep) => [ep, pairs.filter((p) => p.e[ep] === 0).length]));
    const jointPairs = pairs.filter((p) => ENDPOINTS.every((ep) => p.e[ep] === 0)).map((p) => [p.i, p.k]);
    const zero = (a, b, eps) => {
      const p = pairs.find((x) => x.i === a && x.k === b || x.i === b && x.k === a);
      return eps.every((ep) => p.e[ep] === 0);
    };
    const fullPanel = classes(CANDIDATES, (a, b) => zero(a, b, ENDPOINTS));
    const active = CANDIDATES.filter((c) => sub[c][0] > 0);
    const activeEither = classes(active, (a, b) => zero(a, b, ["either"]));
    const overlap = ALL_STATES.filter((s) => fixture(s).commitment && fixture(s).exclusion).length;
    return {
      states: 512,
      positives,
      minimalSets: sets,
      subtraction: sub,
      exchange: pairs,
      invariantPairs: { ...invariant, joint: jointPairs.length },
      jointPairs,
      fullPanelClasses: fullPanel,
      activeEither,
      overlap
    };
  }

  // access/src/lib/schedules/core.ts
  var f = (key, en, ja) => ({ key, en, ja });
  var SCHEDULE_A = [
    { key: "opportunity", en: "Opportunity", ja: "\u6A5F\u4F1A", fields: [
      f("resource", "Resource", "\u8CC7\u6E90"),
      f("controlling_party", "Controlling party", "\u7BA1\u7406\u5F53\u4E8B\u8005"),
      f("eligible_inventory", "Eligible inventory", "\u5BFE\u8C61\u5728\u5EAB"),
      f("allocation_order", "Allocation order", "\u5272\u5F53\u9806\u5E8F"),
      f("time_zone", "Time zone", "\u6642\u9593\u5E2F"),
      f("hold_duration", "Hold duration", "\u4FDD\u7559\u671F\u9593"),
      f("service_method", "Service method", "\u901A\u77E5\u30FB\u9001\u9054\u65B9\u6CD5"),
      f("acceptance_deadline", "Acceptance deadline", "\u53D7\u8AFE\u671F\u9650"),
      f("compensation_remedy", "Compensation and remedy for breach", "\u9055\u53CD\u6642\u306E\u88DC\u511F\u3068\u6551\u6E08"),
      f("extension_powers", "Powers to extend the interval and how they are exercised", "\u671F\u9593\u5EF6\u9577\u306E\u6A29\u9650\u3068\u305D\u306E\u884C\u4F7F\u65B9\u6CD5")
    ] },
    { key: "guarantee", en: "Guarantee", ja: "\u4FDD\u8A3C", fields: [
      f("issuer_beneficiary", "Issuer and beneficiary", "\u767A\u884C\u8005\u3068\u53D7\u76CA\u8005"),
      f("scope_exclusions", "Scope and exclusions", "\u7BC4\u56F2\u3068\u9664\u5916"),
      f("per_case_cap", "Per-case cap", "1\u4EF6\u3042\u305F\u308A\u4E0A\u9650"),
      f("aggregate_limit", "Aggregate limit", "\u7DCF\u984D\u4E0A\u9650"),
      f("reserve_custody", "Reserve custody", "\u6E96\u5099\u91D1\u306E\u4FDD\u7BA1"),
      f("claim_evidence", "Evidence for claims", "\u8ACB\u6C42\u306E\u8A3C\u62E0"),
      f("claim_window", "Claim window", "\u8ACB\u6C42\u671F\u9593"),
      f("appeals", "Appeals", "\u4E0D\u670D\u7533\u7ACB\u3066"),
      f("payout_dates", "Payout dates", "\u652F\u6255\u65E5"),
      f("recovery_limits", "Recovery limits", "\u6C42\u511F\u306E\u5236\u9650"),
      f("run_off", "Run-off authority", "\u30E9\u30F3\u30AA\u30D5\u6A29\u9650"),
      f("person_obligations", "Whether the person's obligations change when the fund pays", "\u57FA\u91D1\u304C\u652F\u6255\u3063\u305F\u3068\u304D\u672C\u4EBA\u306E\u7FA9\u52D9\u304C\u5909\u308F\u308B\u304B"),
      f("recovery_survives", "Whether any contractual right of recovery survives", "\u5951\u7D04\u4E0A\u306E\u6C42\u511F\u6A29\u304C\u5B58\u7D9A\u3059\u308B\u304B")
    ] },
    { key: "review", en: "Review", ja: "\u5BE9\u67FB", fields: [
      f("allowed_challenges", "Allowed challenges", "\u8A8D\u3081\u3089\u308C\u308B\u7570\u8B70"),
      f("representation", "Representation", "\u4EE3\u7406"),
      f("accessible_filing", "Accessible filing", "\u5229\u7528\u3057\u3084\u3059\u3044\u7533\u7ACB\u3066\u65B9\u6CD5"),
      f("neutral_reviewer", "Neutral reviewer", "\u4E2D\u7ACB\u7684\u5BE9\u67FB\u8005"),
      f("decision_powers", "Decision powers", "\u6C7A\u5B9A\u6A29\u9650"),
      f("ack_deadline", "Acknowledgment deadline", "\u53D7\u9818\u78BA\u8A8D\u306E\u671F\u9650"),
      f("urgent_route", "Urgent route", "\u7DCA\u6025\u7D4C\u8DEF"),
      f("escalation", "Escalation", "\u4E0A\u7533"),
      f("independent_review", "Independent review", "\u72EC\u7ACB\u5BE9\u67FB"),
      f("implementation_receipts", "Implementation receipts from each actor whose system must change", "\u30B7\u30B9\u30C6\u30E0\u5909\u66F4\u304C\u5FC5\u8981\u306A\u5404\u4E3B\u4F53\u306E\u5B9F\u65BD\u53D7\u9818\u8A3C"),
      f("external_rights", "External rights and deadlines preserved", "\u4FDD\u6301\u3055\u308C\u308B\u5916\u90E8\u306E\u6A29\u5229\u3068\u671F\u9650")
    ] },
    { key: "disputed_expansion", en: "Disputed expansion", ja: "\u4E89\u3044\u306E\u3042\u308B\u62E1\u5927", fields: [
      f("pause_representative", "Elected representative empowered to pause issuance", "\u767A\u884C\u505C\u6B62\u306E\u6A29\u9650\u3092\u3082\u3064\u9078\u51FA\u4EE3\u8868"),
      f("stop_enforcer", "Issuer that enforces the stop", "\u505C\u6B62\u3092\u57F7\u884C\u3059\u308B\u767A\u884C\u8005"),
      f("reviewer_substitute", "Independent reviewer and substitute", "\u72EC\u7ACB\u5BE9\u67FB\u8005\u3068\u305D\u306E\u4EE3\u66FF"),
      f("notice_review_deadlines", "Notice and review deadlines", "\u901A\u77E5\u3068\u5BE9\u67FB\u306E\u671F\u9650"),
      f("protected_obligations", "Protected outstanding obligations", "\u4FDD\u8B77\u3055\u308C\u308B\u65E2\u5B58\u50B5\u52D9"),
      f("alternative_inventory", "Alternative inventory", "\u4EE3\u66FF\u5728\u5EAB"),
      f("bridge_funding", "Bridge funding and its duration", "\u3064\u306A\u304E\u8CC7\u91D1\u3068\u305D\u306E\u671F\u9593"),
      f("reopen_requirements", "Signatures and verification required to reopen", "\u518D\u958B\u306B\u5FC5\u8981\u306A\u7F72\u540D\u3068\u691C\u8A3C"),
      f("displaced_applicants", "Fate of applicants displaced during the pause", "\u505C\u6B62\u4E2D\u306B\u62BC\u3057\u51FA\u3055\u308C\u305F\u7533\u8ACB\u8005\u306E\u6271\u3044")
    ] },
    { key: "data", en: "Data", ja: "\u30C7\u30FC\u30BF", fields: [
      f("purpose", "Purpose", "\u76EE\u7684"),
      f("roles", "Roles", "\u5F79\u5272"),
      f("recipients", "Permitted recipients", "\u8A31\u53EF\u3055\u308C\u305F\u53D7\u9818\u8005"),
      f("restricted", "Restricted material", "\u5236\u9650\u60C5\u5831"),
      f("access_records", "Access records", "\u30A2\u30AF\u30BB\u30B9\u8A18\u9332"),
      f("correction_propagation", "Correction propagation", "\u8A02\u6B63\u306E\u4F1D\u64AD"),
      f("retention", "Retention and legal preservation", "\u4FDD\u5B58\u3068\u6CD5\u7684\u4FDD\u5168"),
      f("deletion", "Deletion", "\u524A\u9664"),
      f("portability", "Portability", "\u79FB\u8EE2\u53EF\u80FD\u6027"),
      f("subcontracting", "Subcontracting", "\u518D\u59D4\u8A17"),
      f("incident_response", "Incident response", "\u4E8B\u6545\u5BFE\u5FDC"),
      f("zero_share_proofs", "Proofs verifiable without sharing the eligibility evidence", "\u9069\u683C\u6027\u306E\u8A3C\u62E0\u3092\u5171\u6709\u305B\u305A\u306B\u691C\u8A3C\u3067\u304D\u308B\u8A3C\u660E")
    ] },
    { key: "governance", en: "Governance", ja: "\u30AC\u30D0\u30CA\u30F3\u30B9", fields: [
      f("membership", "Membership and affected-party standing", "\u69CB\u6210\u54E1\u8CC7\u683C\u3068\u5F71\u97FF\u3092\u53D7\u3051\u308B\u8005\u306E\u5F53\u4E8B\u8005\u9069\u683C"),
      f("delegated_authority", "Attribution of delegated authority", "\u59D4\u4EFB\u3055\u308C\u305F\u6A29\u9650\u306E\u5E30\u5C5E"),
      f("amendment_procedure", "Amendment procedure", "\u6539\u6B63\u624B\u7D9A"),
      f("quorum", "Quorum", "\u5B9A\u8DB3\u6570"),
      f("dissent_urgent", "Terms for dissent and urgent protective action", "\u7570\u8B70\u3068\u7DCA\u6025\u4FDD\u8B77\u63AA\u7F6E\u306E\u6761\u4EF6"),
      f("conflicts", "Conflicts and recusal", "\u5229\u76CA\u76F8\u53CD\u3068\u56DE\u907F"),
      f("sponsor_rights", "Sponsor rights", "\u30B9\u30DD\u30F3\u30B5\u30FC\u306E\u6A29\u5229"),
      f("continuity", "Continuity of existing commitments", "\u65E2\u5B58\u7D04\u675F\u306E\u7D99\u7D9A"),
      f("publication", "Routine publication of aggregate outcomes", "\u96C6\u8A08\u7D50\u679C\u306E\u5B9A\u671F\u516C\u8868"),
      f("consultation_vs_consent", "Consultation distinguished from consent", "\u5354\u8B70\u3068\u540C\u610F\u306E\u533A\u5225"),
      f("operative_signatories", "Signatories required to make an amendment operative", "\u6539\u6B63\u3092\u767A\u52B9\u3055\u305B\u308B\u7F72\u540D\u8005")
    ] }
  ];
  var SCHEDULE_B = [
    { key: "event", en: "1. Closing event", ja: "1. \u9589\u9396\u4E8B\u8C61", fields: [
      f("event", "Event that closed or threatened to close the opportunity", "\u6A5F\u4F1A\u3092\u9589\u3058\u305F\u3001\u307E\u305F\u306F\u9589\u3058\u304B\u3051\u305F\u4E8B\u8C61"),
      f("rule_version", "Rule version", "\u898F\u5247\u306E\u7248"),
      f("source", "Source", "\u60C5\u5831\u6E90"),
      f("deployer", "Deployer", "\u904B\u7528\u8005"),
      f("controlling_party", "Controlling party", "\u7BA1\u7406\u5F53\u4E8B\u8005")
    ] },
    { key: "timing", en: "2. Knowledge and constraints", ja: "2. \u8A8D\u77E5\u3068\u5236\u7D04", fields: [
      f("first_knowable", "When the applicant could first know of the event", "\u7533\u8ACB\u8005\u304C\u4E8B\u8C61\u3092\u6700\u521D\u306B\u77E5\u308A\u5F97\u305F\u6642\u70B9"),
      f("would_expire", "When the opportunity would otherwise expire", "\u6A5F\u4F1A\u304C\u672C\u6765\u5931\u52B9\u3059\u308B\u6642\u70B9"),
      f("material_constraints", "Material constraints that affected participation", "\u53C2\u52A0\u306B\u5F71\u97FF\u3057\u305F\u7269\u8CEA\u7684\u5236\u7D04")
    ] },
    { key: "challenge", en: "3. Challenge", ja: "3. \u7570\u8B70", fields: [
      f("challenge", "Challenge", "\u7570\u8B70"),
      f("recipient", "Recipient", "\u53D7\u9818\u8005"),
      f("acknowledgment", "Acknowledgment", "\u53D7\u9818\u78BA\u8A8D"),
      f("decision", "Decision", "\u6C7A\u5B9A"),
      f("operative_changes", "Operative changes", "\u5B9F\u65BD\u3055\u308C\u305F\u5909\u66F4"),
      f("disagreements", "Disagreements about the evidence (preserved)", "\u8A3C\u62E0\u3092\u3081\u3050\u308B\u4E0D\u4E00\u81F4\uFF08\u4FDD\u6301\uFF09")
    ] },
    { key: "hold", en: "4. Hold, substitute or bridge", ja: "4. \u4FDD\u7559\u30FB\u4EE3\u66FF\u7D04\u675F\u30FB\u3064\u306A\u304E", fields: [
      f("measure", "Hold, substitute undertaking or bridge", "\u4FDD\u7559\u3001\u4EE3\u66FF\u7D04\u675F\u3001\u307E\u305F\u306F\u3064\u306A\u304E"),
      f("obligor", "Obligor", "\u50B5\u52D9\u8005"),
      f("spending_authority", "Spending authority", "\u652F\u51FA\u6A29\u9650"),
      f("cap", "Cap", "\u4E0A\u9650"),
      f("dates", "Dates", "\u65E5\u4ED8"),
      f("delivery_proof", "Proof of actual delivery", "\u5B9F\u969B\u306E\u63D0\u4F9B\u306E\u8A3C\u660E")
    ] },
    { key: "final_state", en: "5. Final state", ja: "5. \u6700\u7D42\u72B6\u614B", fields: [
      f("final_opportunity", "Final opportunity state", "\u6A5F\u4F1A\u306E\u6700\u7D42\u72B6\u614B"),
      f("receipt", "Person's receipt of the resource", "\u672C\u4EBA\u306B\u3088\u308B\u8CC7\u6E90\u306E\u53D7\u9818"),
      f("replacement_or_restoration", "Equivalent replacement or original restoration (kept separate)", "\u540C\u7B49\u4EE3\u66FF\u304B\u539F\u72B6\u56DE\u5FA9\u304B\uFF08\u533A\u5225\u3057\u3066\u8A18\u9332\uFF09"),
      f("equivalence_assessor", "Who assessed equivalence", "\u540C\u7B49\u6027\u306E\u8A55\u4FA1\u8005"),
      f("equivalence_criteria", "Criteria for equivalence", "\u540C\u7B49\u6027\u306E\u57FA\u6E96")
    ] },
    { key: "flows", en: "6. Money, time and work", ja: "6. \u91D1\u92AD\u30FB\u6642\u9593\u30FB\u52B4\u50CD", fields: [
      f("money", "Money across parties", "\u5F53\u4E8B\u8005\u9593\u306E\u91D1\u92AD"),
      f("time", "Time across parties", "\u5F53\u4E8B\u8005\u9593\u306E\u6642\u9593"),
      f("work", "Work across parties", "\u5F53\u4E8B\u8005\u9593\u306E\u52B4\u50CD"),
      f("recourse_fees", "Recourse and fees", "\u6C42\u511F\u3068\u624B\u6570\u6599"),
      f("residual_risk", "Residual risk", "\u6B8B\u5B58\u30EA\u30B9\u30AF"),
      f("unpaid_labor", "Unpaid labor", "\u7121\u511F\u52B4\u50CD")
    ] },
    { key: "follow_up", en: "7. Follow-up", ja: "7. \u8FFD\u8DE1", fields: [
      f("survives", "Whether the resource and revised rule survive the agreed follow-up period", "\u8CC7\u6E90\u3068\u6539\u6B63\u898F\u5247\u304C\u5408\u610F\u3057\u305F\u8FFD\u8DE1\u671F\u9593\u3092\u5B58\u7D9A\u3057\u305F\u304B"),
      f("removed_dependencies", "Dependencies removed", "\u9664\u53BB\u3055\u308C\u305F\u4F9D\u5B58"),
      f("introduced_dependencies", "Dependencies introduced", "\u65B0\u305F\u306B\u751F\u3058\u305F\u4F9D\u5B58"),
      f("who_can_change", "Who can change them", "\u305D\u308C\u3092\u5909\u66F4\u3067\u304D\u308B\u8005")
    ] }
  ];
  var SCHEDULES = { A: SCHEDULE_A, B: SCHEDULE_B };
  var ALL_KEYS = {
    A: SCHEDULE_A.flatMap((s) => s.fields.map((x) => `${s.key}.${x.key}`)),
    B: SCHEDULE_B.flatMap((s) => s.fields.map((x) => `${s.key}.${x.key}`))
  };
  var NOT_BINDING = {
    en: "Draft for discussion only. Not a contract, offer, guarantee or legal advice. Nothing here is signed or executed by this application. Guarantee, payment and legal services are suspended pending legal review.",
    ja: "\u691C\u8A0E\u7528\u306E\u8349\u6848\u3067\u3059\u3002\u5951\u7D04\u3001\u7533\u8FBC\u307F\u3001\u4FDD\u8A3C\u3001\u6CD5\u7684\u52A9\u8A00\u3067\u306F\u3042\u308A\u307E\u305B\u3093\u3002\u672C\u30A2\u30D7\u30EA\u306F\u4F55\u3082\u7F72\u540D\u30FB\u57F7\u884C\u3057\u307E\u305B\u3093\u3002\u4FDD\u8A3C\u30FB\u6C7A\u6E08\u30FB\u6CD5\u5F8B\u30B5\u30FC\u30D3\u30B9\u306F\u6CD5\u52D9\u78BA\u8A8D\u307E\u3067\u505C\u6B62\u3057\u3066\u3044\u307E\u3059\u3002"
  };

  // access/src/lib/reproduction/registry.ts
  var REPRO_CLASSES = ["exact_reproduction", "numerical_within_tolerance", "independent_reimplementation", "conceptual_replication", "not_reproducible"];
  var EXPERIMENTS = [
    // ---- Book I ----
    { id: "I-15-reserve", book: "I", section: "\xA715", title: "Illustrative pilot: 20 leases \xD7 \xA5210,000 cap = \xA54.2m nominal exposure; B \u2212 E \u2265 g admission", cls: "exact_reproduction", code: "guarantee/sim.ts, recourse/core.ts admissible", app: "/guarantee", evidence: "unit guarantee-sim, recourse" },
    // ---- Book II ----
    { id: "II-mechanisms", book: "II", section: "comparative mechanism study", title: "Authenticated local workspace and mechanism comparisons", cls: "conceptual_replication", code: "rcs/simulator.ts", app: "/rcs/simulator", evidence: "unit rcs", missing: "Book_II_AI/CSCS_Final_Research_Code.zip" },
    // ---- Book III ----
    { id: "III-11-2-studyI", book: "III", section: "\xA711.2", title: "Study I: 384 WDT conditions (T 192, E 176, P 192, D 72, compound 28)", cls: "independent_reimplementation", code: "production/core.ts studyOne", app: "/rcs/production/lab", evidence: "unit production (all printed counts agree)", differences: "Rules reconstructed from the prose; the printed counts agree, but the original model was not available to compare code.", missing: "CSCS_Autonomous_Production_Collective_Reproduction_Research_Code.zip" },
    { id: "III-11-11-exact", book: "III", section: "\xA72.6, \xA77.1, \xA711.11, \xA711.13", title: "Exact countermodels: labour content (26/11, 34/11) \u2192 (0, 0); allocation 20 vs 100; cash transfer 80 \u2192 80; nonmonetary gate; franchise 7/12 vs 4/9", cls: "exact_reproduction", code: "production/core.ts (exact rationals)", app: "/rcs/production/lab", evidence: "unit production (exact)" },
    ...["\xA711.3 Study II (circulation)", "\xA711.4\u2013\xA711.5 Study III (equipment access)", "\xA711.6\u2013\xA711.7 Study IV (two-department stress)", "\xA711.8 Study V (zero-wage limit and price of control)", "\xA711.9\u2013\xA711.10 Study VI (association panel)", "\xA711.12 Study VII (collective_model.py franchise and participation)"].map((t, i) => ({
      id: `III-study-${["II", "III", "IV", "V", "VI", "VII"][i]}`,
      book: "III",
      section: t.split(" ")[0],
      title: t.slice(t.indexOf(" ") + 1),
      cls: "not_reproducible",
      code: "\u2014",
      app: null,
      evidence: "\u2014",
      differences: "The Phase 9 integrated model is a different, coarser construction and is not counted as a reproduction.",
      missing: "Python supplements of CSCS_Autonomous_Production_Collective_Reproduction_Research_Code.zip (e.g. collective_model.py); several stochastic rules and orderings are not fixed by the prose"
    })),
    // ---- Book IV ----
    { id: "IV-8-studyA", book: "IV", section: "\xA78", title: "Study A: 512 assignments, minimal sets, exchange audit", cls: "independent_reimplementation", code: "protection/core.ts studyA", app: "/rcs/protection/lab", evidence: "unit protection (printed counts agree)", differences: "Fixture reconstructed from published counts; model.py not in hand.", missing: "Pre_Offence_Operational_Shapes_Final_Research.zip (model.py)" },
    { id: "IV-10-studyB", book: "IV", section: "\xA710.1\u2013\xA710.3", title: "Study B: 64 conditions \xD7 seeds, nine arms", cls: "independent_reimplementation", code: "protection/core.ts studyB", app: "/rcs/protection/lab", evidence: "unit + rcs_phase7", differences: "Own seeds; means near the printed ones with the same directions, not equal.", missing: "extension.py" },
    { id: "IV-10-4-queue", book: "IV", section: "\xA710.4\u2013\xA710.5", title: "Dated-queue study (1,024 policy-world records)", cls: "not_reproducible", code: "\u2014", app: null, evidence: "\u2014", missing: "continuity.py and its unit tests (Appendix A lists them; the archive is not in hand)" },
    { id: "IV-10-6-continuity", book: "IV", section: "\xA710.6\u2013\xA710.7", title: "Continuity (768 records) and renewal (1,280 records; 7,680 nested rows)", cls: "not_reproducible", code: "\u2014", app: null, evidence: "\u2014", missing: "continuity.py, renewal.py, renewal_data.sha256" },
    // ---- Book V (supplement in hand) ----
    ...[
      ["V-12-T2", "\xA712", "Accounting comparison, 32 conditions \xD7 6 labels (Table 2)", "rsrs_model.py; TS rsrs/core.ts accountingModel (same inputs, row by row)"],
      ["V-12-T3", "\xA712.1\u2013\xA712.2", "Graph-constrained redistribution, 960 runs, 34,099 checks (Table 3)", "rsrs_graph.py"],
      ["V-12-T4", "\xA712.4", "Matched longitudinal factorial, 5,120 records, 135,672 assertions (Table 4)", "rsrs_dynamic_corrected.py"],
      ["V-12-T5", "\xA712.6", "Matched removal and the technical screen 12/4/10/2 (Table 5)", "rsrs_counterfactual.py, rsrs_legacy_screen.py"],
      ["V-12-T6", "\xA712.8", "Composite research bodies: 1,024 configurations, 73,728 records, 1,111,604 assertion groups (Table 6)", "rsrs_composite.py"],
      ["V-12-T7", "\xA712.9", "Dynamic RDT proxies (Table 7); observed exclusion stays unknown", "rsrs_composite.py"],
      ["V-12-T8", "\xA712.9", "CDT proxies under commons governance (Table 8)", "rsrs_composite.py"],
      ["V-12-9-persistence", "\xA712.9", "Persistence of the 192 local endpoint passes", "rsrs_persistence_screen.py"],
      ["V-12-T9", "\xA712.10", "Time recapture sensitivity (Table 9)", "rsrs_composite.py"],
      ["V-12-T10", "\xA712.12", "Exact ready-batch vs greedy on the 64 keyed instances (Table 10)", "rsrs_composite.py exact_benchmark; TS reproduction/keyed.ts (same keyed inputs)"],
      ["V-12-T11", "\xA712.13", "Successor-evaluator stress test and temporal CDT (Table 11)", "rsrs_successor.py"],
      ["V-12-T12", "\xA712.14", "Material renewal, deficit and recovery (Table 12)", "rsrs_successor.py"],
      ["V-12-15", "\xA712.15", "Conditional question generation and held-out checks 224/104/180/202", "rsrs_successor.py"]
    ].map(([id, section, title, code]) => ({ id, book: "V", section, title, cls: "exact_reproduction", code, app: "/rcs/reproduction", evidence: `research/reproduce.py \u2192 report.json row ${id}; tests/reproduction` })),
    // ---- Book VI ----
    { id: "VI-6-Q", book: "VI", section: "\xA76", title: "Experiment Q: density-matrix Grover search, 224 evaluations (Table 3)", cls: "exact_reproduction", code: "research/reproduce.py (NumPy) and atlas/core.ts groverDensity, compared per evaluation", app: "/rcs/atlas/lab", evidence: "tests/reproduction bridge (TS = Python to 1e-12; Table 3 to six decimals)", differences: "Classical numerical simulation of the equations printed in \xA76. No quantum processor was used; this is not a quantum-hardware result." },
    { id: "VI-7-P", book: "VI", section: "\xA77\u2013\xA78", title: "Experiment P: 4,032 trajectories, A(t)/L(t) windows (Tables 5\u20136)", cls: "independent_reimplementation", code: "atlas/core.ts experimentP", app: "/rcs/atlas/lab", evidence: "unit atlas (every printed number agrees)", differences: "Model reconstructed from published numbers; agreement does not upgrade the class.", missing: "model.py" },
    { id: "VI-9-T", book: "VI", section: "\xA79", title: "Experiment T: carry vs funded release (Table 7)", cls: "independent_reimplementation", code: "atlas/core.ts experimentT", app: "/rcs/atlas/lab", evidence: "unit atlas", missing: "extension.py" },
    { id: "VI-10-E", book: "VI", section: "\xA710", title: "Experiment E: entry under standing rules (Table 8)", cls: "independent_reimplementation", code: "atlas/core.ts experimentE", app: "/rcs/atlas/lab", evidence: "unit atlas", missing: "extension.py" },
    { id: "VI-11-BS", book: "VI", section: "\xA711\u2013\xA712", title: "Experiments B (128 fixtures) and S (22 withdrawals), remote delay, RDT witness", cls: "independent_reimplementation", code: "atlas/core.ts", app: "/rcs/atlas/lab", evidence: "unit atlas", missing: "extension.py, evidence_fixtures.csv, scale_withdrawal.csv" },
    // ---- Book VII ----
    { id: "VII-4-cdt-216", book: "VII", section: "\xA74", title: "CDT paper: 216 configurations (144 retain output, 80 floor, 20 local, 10 upstream); 144 matched worlds \xD7 4 controllers", cls: "not_reproducible", code: "\u2014", app: null, evidence: "\u2014", missing: "The Capital Discard Threshold (Fujie, 7 Dec 2026) and its code" },
    { id: "VII-4-xeno-486", book: "VII", section: "\xA74", title: "Xenoscience comparison: 486 configurations, 132 satisfying the technical/economic conjunction", cls: "not_reproducible", code: "\u2014", app: null, evidence: "\u2014", missing: "The Political Economy of Xenoscience (Fujie, 6 Dec 2026) and its code" },
    { id: "VII-5-successor-robots", book: "VII", section: "\xA75", title: "When Successor Robots Inherit the Test: 48 lineages, score 0.464 \u2192 0.983, release 0.801 \u2192 0, authority arm 0.750", cls: "not_reproducible", code: "\u2014", app: null, evidence: "\u2014", missing: "When Bodies Design Their Successors (Fujie, 5 Dec 2026) and its code" },
    { id: "VII-8-integrated", book: "VII", section: "\xA78", title: "Four/five-arm falsification comparison", cls: "conceptual_replication", code: "integration/sim.ts", app: "/rcs/integration", evidence: "unit integration-sim + rcs_phase9", differences: "The book states this comparison is a research design, not a completed experiment; the app's synthetic run is a construction of its own." },
    // ---- Recourse After Approval ----
    { id: "R-panel-1", book: "Recourse", section: "\xA73\u2013\xA77", title: "First panel: 12 policies \xD7 32 scenarios \xD7 16 seeds (Tables 3\u20135)", cls: "independent_reimplementation", code: "recourse/core.ts panel", app: "/org/recourse", evidence: "unit recourse", differences: "Own population generator and seeds; Table 3 is not reproduced exactly.", missing: "CSCS_Reproducibility_Package_Final.zip" },
    { id: "R-panel-2", book: "Recourse", section: "\xA78\u2013\xA712", title: "Second panel: 8 institutional profiles \xD7 11 arms (Tables 6\u20138), authorisation and breach chain, sponsor exit with run-off, 30/90-day continuity", cls: "independent_reimplementation", code: "recourse/panel2.ts secondPanel", app: "/org/recourse?panel=2", evidence: "unit recourse-panel2", differences: "Stage draws, applicant margins, the delayed-release pass, re-proposal after a failed chain and the sponsor-exit reading (joint replenishment whose top-ups stop at wave 2) are this build's own; the probabilities and gates printed in \xA79 are used as printed. Ideal-profile arms reproduce this build's first panel record for record, and staffed = full CSCS in every run. Phase 12 cause analysis of the gap to Table 7 (8 seeds, full arm, net per 640; no parameter was moved toward the book): (1) defect fixed \u2014 institutional draws (vote, assent, activation, breach, detection, restoration) were keyed on seed only, so all 32 scenarios of a seed shared one political history and the authorisation counts could only be multiples of 32 (no effective amendment 96/256 split 64 proposal-only / 32 signed-not-activated); they are now drawn per run, common to all arms: 87/256 split 16 / 71 (book 96: 32 / 64). (2) Inherited from the first panel, not a second-panel effect: the ordinary arm is 214.16 here against 222.56 implied by the book (Table 7 move-ins \u2212 net), and ideal full is 269.15 against 263.70, so ideal net is +54.99 against +41.14; the first panel's own population generator and score model (Table 3 not reproduced) carry this +13.85. (3) Relative to each build's own ideal, the stress penalty is larger here: joint stress \u221231.97 (book \u221221.67), replenishment adds +10.17 (+6.10), sponsor exit removes \u221231.59 from replenishment (\u221222.17). Present means: joint stress net +23.02 (book +19.47), scarce \u22122.54 (\u22128.32), 90-day +19.38 (+15.39), negative 69/256 (92); joint + replenishment +33.19 (+25.57), scarce +2.48 (\u22126.36), negative 49 (83); sponsor exit +1.60 (+3.40), scarce \u221215.32 (\u221214.86), 90-day +2.48 (+2.54), negative 104 (130). The remaining differences sit in the choices the text does not fix (listed first above); they cannot be attributed further without the package's code. Whether the original draws institutional events per run or shares streams across the 32 scenarios could not be checked: CSCS_Reproducibility_Package_Final.zip is not in hand, so per-run drawing is this build's choice, made because shared streams turn 32 scenarios into one draw (counts locked to multiples of 32), not to approach Table 7 \u2014 it moved several values away from the book (joint-stress scarce \u22124.59 \u2192 \u22122.54 against \u22128.32; sponsor-exit negative runs 118 \u2192 104 against 130; joint-replenishment net +30.46 \u2192 +33.19 against +25.57). Before (shared streams): joint stress +19.78, scarce \u22124.59, negative 77; joint + replenishment +30.46; sponsor exit \u22122.38, scarce \u221219.69, negative 118. The class stays independent_reimplementation.", missing: "CSCS_Reproducibility_Package_Final.zip (22,528 summary records, 90,112 wave records)" },
    { id: "R-sensitivity", book: "Recourse", section: "\xA713\u2013\xA715", title: "Day-order sensitivity, native allocation algorithms, global recourse reference", cls: "not_reproducible", code: "\u2014", app: null, evidence: "\u2014", missing: "CSCS_Reproducibility_Package_Final.zip" }
  ];
  function reproductionSummary(list2 = EXPERIMENTS) {
    const byClass = Object.fromEntries(REPRO_CLASSES.map((c) => [c, list2.filter((e) => e.cls === c).length]));
    return { total: list2.length, byClass };
  }

  // access/src/lib/thresholds/dynamics.ts
  var PERSON_KEYS = /^(person|people|worker|employee|employ|employment|hire|fire|dismiss|terminate|exclude|exclusion_decision|blacklist|score|rank|credit_score|eligib)/i;
  function assertNoPersonDecision(x, path = "") {
    if (x && typeof x === "object") {
      for (const [k, v] of Object.entries(x)) {
        if (PERSON_KEYS.test(k)) throw new Error(`person_decision_field_refused:${path}${k}`);
        assertNoPersonDecision(v, `${path}${k}.`);
      }
    }
  }

  // ios/Engine/entry.ts
  var ENGINE_VERSION = "cscs-ios-engine-1.0.0";
  var InputError = class extends Error {
  };
  var need = (c, msg) => {
    if (!c) throw new InputError(msg);
  };
  var isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  var oneOf = (v, xs, name) => {
    need(typeof v === "string" && xs.includes(v), `${name} must be one of: ${xs.join(", ")}`);
    return v;
  };
  var int = (v, lo, hi, name, dflt) => {
    if (v === void 0 && dflt !== void 0) return dflt;
    need(Number.isInteger(v) && v >= lo && v <= hi, `${name} must be an integer from ${lo} to ${hi}`);
    return v;
  };
  var num = (v, lo, hi, name) => {
    need(typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi, `${name} must be a number from ${lo} to ${hi}`);
    return v;
  };
  var list = (v, name, max, min = 0) => {
    need(Array.isArray(v) && v.length >= min && v.length <= max, `${name} must be a list of ${min} to ${max} items`);
    return v;
  };
  var objs = (v, name, max, dflt) => {
    if (v === void 0 && dflt) return dflt;
    const xs = list(v, name, max);
    xs.forEach((x, i) => need(isObj(x), `${name}[${i}] must be an object`));
    return xs;
  };
  var str = (v, name, nullable = false) => need(typeof v === "string" || nullable && (v === null || v === void 0), `${name} must be text${nullable ? " or null" : ""}`);
  var bool = (v, name, nullable = false) => need(typeof v === "boolean" || nullable && v === null, `${name} must be true or false${nullable ? " or null" : ""}`);
  var date = (v, name) => need(typeof v === "string" && !Number.isNaN(new Date(v).getTime()), `${name} must be a date (YYYY-MM-DD)`);
  var seedRange = (n) => Array.from({ length: n }, (_, i) => i);
  var RCS_LIMITS = { researchers: [20, 400, true], periods: [4, 36, true], groups: [1, 12, true], tenure: [1, 48, true], delegates: [1, 50, true], committeeSize: [1, 50, true], guarantorAcquaintances: [1, 50, true] };
  function rcsConfig(a) {
    const c = a.config === void 0 ? {} : a.config;
    need(isObj(c), "config must be an object");
    if (a.ablation !== void 0) bool(a.ablation, "ablation");
    const cfg = c;
    for (const [k, v] of Object.entries(cfg)) {
      need(k in DEFAULT_CONFIG, `config.${k} is not a parameter of the simulator`);
      if (k === "seeds") {
        const xs = list(v, "config.seeds", 12, 1);
        xs.forEach((x, i) => int(x, 0, 1e6, `config.seeds[${i}]`));
        need(new Set(xs).size === xs.length, "config.seeds must not repeat");
      } else if (k in RCS_LIMITS) {
        const [lo, hi] = RCS_LIMITS[k];
        int(v, lo, hi, `config.${k}`);
      } else {
        const d = DEFAULT_CONFIG[k];
        if (typeof d === "number") num(v, -1e6, 1e6, `config.${k}`);
        else if (typeof d === "string") need(typeof v === "string", `config.${k} must be text`);
        else if (isObj(d)) {
          need(isObj(v), `config.${k} must be an object`);
          for (const [kk, vv] of Object.entries(v)) {
            need(kk in d, `config.${k}.${kk} is not a parameter`);
            num(vv, -1e6, 1e6, `config.${k}.${kk}`);
          }
        }
      }
    }
    return { ...DEFAULT_CONFIG, ...cfg };
  }
  function wdtParams(a) {
    const three = (v, name) => {
      const xs = list(v, name, 3, 3);
      xs.forEach((x, i) => num(x, 0, 1, `${name}[${i}]`));
    };
    three(a.a, "a");
    if (a.weights !== void 0) three(a.weights, "weights");
    num(a.wage, 0, 1e6, "wage");
    num(a.decay, 0, 1, "decay");
    num(a.renewal, 0, 1, "renewal");
    num(a.transition, 0, 1e6, "transition");
    if (a.floor !== void 0) num(a.floor, 0, 1, "floor");
    return a;
  }
  function relation(a) {
    str(a.fromShape, "fromShape");
    str(a.toShape, "toShape");
    for (const k of ["fromMs", "toMs"]) list(a[k], k, 11).forEach((x, i) => str(x, `${k}[${i}]`));
    oneOf(a.kind, BRIDGE_KINDS, "kind");
    oneOf(a.status, BRIDGE_STATUSES, "status");
    for (const k of ["coupling", "changeTest", "rival", "addressDomain"]) str(a[k], k, true);
    if (a.fiveS !== void 0) need(isObj(a.fiveS), "fiveS must be an object");
    if (a.clocks !== void 0) need(isObj(a.clocks), "clocks must be an object");
    if (a.losses !== void 0) list(a.losses, "losses", 20).forEach((x, i) => str(x, `losses[${i}]`));
    return a;
  }
  var PROHIBITED = [
    "single person credit score",
    "ranking of people",
    "crime prediction",
    "automatic exclusion",
    "automatic punishment",
    "employment or credit screening",
    "real financial guarantee",
    "payment",
    "lending",
    "real-estate brokerage",
    "legal service"
  ];
  var OPS = {
    // ---- reference data
    "meta": { kind: "reference", source: "engine", run: () => ({ engine: ENGINE_VERSION, ops: Object.keys(OPS), prohibited: PROHIBITED, aggregateExemptions: Object.entries(OPS).flatMap(([op, o]) => Object.entries(o.aggregate ?? {}).map(([field, reason]) => ({ op, field, reason }))) }) },
    "registry": { kind: "reference", source: "Phase 11\u201312 reproduction registry", run: () => ({ experiments: EXPERIMENTS, summary: reproductionSummary(), classes: REPRO_CLASSES }) },
    "msoi.atlas": { kind: "reference", source: "Book VI Table 1, Book IV \xA75.1", run: () => ({ levels: MS_LEVELS, atlas: MS_ATLAS, fiveS: FIVE_S, fiveSAggregation: FIVE_S_AGGREGATION, bridgeKinds: BRIDGE_KINDS, bridgeStatuses: BRIDGE_STATUSES, losses: LOSS_KINDS, clocks: CLOCKS }) },
    "schedules": { kind: "reference", source: "Schedules A\u2013B", run: () => ({ schedules: SCHEDULES, notBinding: NOT_BINDING }) },
    "constitution.reference": { kind: "reference", source: "Book VII (non-conversion constitution)", run: () => ({ registers: REGISTERS, registerRules: REGISTER_RULES, thresholdKinds: THRESHOLD_KINDS, thresholdRegisters: THRESHOLD_REGISTERS, registerMeaning: REGISTER_MEANING, gates: GATE_TEXT, mandatoryGates: MANDATORY_GATES }) },
    "iros.reference": { kind: "reference", source: "IROS", run: () => ({ capacities: CAPACITIES, equivalence: EQUIVALENCE_CONDITIONS, notGrounds: NOT_GROUNDS_FOR_EQUIVALENCE, successionKinds: SUCCESSION_KINDS, challengeKinds: CHALLENGE_KINDS }) },
    // ---- checks (the same rules the web build enforces)
    "msoi.relation": { kind: "check", source: "Book VI \xA74, Book IV \xA75.1", run: (a) => {
      const r = relation(a);
      return { problems: relationProblems(r), hypothetical: relationIsHypothetical(r) };
    } },
    "constitution.conversion": { kind: "check", source: "Book VII non-conversion", run: (a) => {
      oneOf(a.from, REGISTERS, "from");
      oneOf(a.to, REGISTERS, "to");
      str(a.kind, "kind");
      return checkConversion(a.from, a.to, a.kind);
    } },
    "constitution.threshold": { kind: "check", source: "Book VII \xA74 (RDT / WDT / CDT)", run: (a) => {
      const kind = oneOf(a.kind, THRESHOLD_KINDS, "kind");
      const scope = a.scope === void 0 ? "local" : oneOf(a.scope, ["local", "wider"], "scope");
      const fs = objs(a.findings, "findings", 500, []);
      fs.forEach((f2, i) => {
        str(f2.register, `findings[${i}].register`);
        str(f2.disposition, `findings[${i}].disposition`);
        date(f2.created_at, `findings[${i}].created_at`);
      });
      return evaluateThreshold(kind, scope, fs);
    } },
    "constitution.rdtCdt": { kind: "check", source: "Book VII \xA74", run: (a) => {
      bool(a.rdt, "rdt");
      bool(a.cdt, "cdt");
      return { reading: interpretRdtCdt(a.rdt, a.cdt) };
    } },
    "constitution.timeDividend": { kind: "check", source: "Book VII \xA77 (time dividend)", run: (a) => {
      const es = objs(a.entries, "entries", 1e3, []);
      es.forEach((e, i) => {
        oneOf(e.phase, ["before", "after"], `entries[${i}].phase`);
        str(e.category, `entries[${i}].category`);
        str(e.bearer, `entries[${i}].bearer`);
        num(e.hours, 0, 1e5, `entries[${i}].hours`);
      });
      return timeDividend(es);
    } },
    "constitution.gates": { kind: "check", source: "Book VII (collective governance gates)", run: (a) => {
      const rs = objs(a.reports, "reports", 1e3, []);
      rs.forEach((r, i) => {
        str(r.gate, `reports[${i}].gate`);
        str(r.status, `reports[${i}].status`);
        date(r.created_at, `reports[${i}].created_at`);
        for (const k of ["helped", "harmed", "displaced"]) if (r[k] !== void 0 && r[k] !== null) num(r[k], 0, 1e9, `reports[${i}].${k}`);
      });
      return gateSummary(rs);
    } },
    "constitution.expiry": { kind: "check", source: "Book VII \xA79 (institutional expiry)", run: (a) => {
      const st = a;
      if (!st || !st.status || !st.kind || !Array.isArray(st.recourse) || !Array.isArray(st.obligations) || typeof st.criteria !== "object") throw new InputError("expiry_state_incomplete: status, kind, recourse, obligations and criteria are required");
      const r = expiryNext(st);
      return { ...r, retentionCriteria: RETENTION_CRITERIA, institutionStatusIfAdvanced: r.next ? institutionStatusFor(r.next, st.kind) : null };
    } },
    "iros.finding": { kind: "check", source: "IROS", run: (a) => {
      bool(a.interventionFailed, "interventionFailed");
      str(a.comparisonContract, "comparisonContract", true);
      oneOf(a.contribution, ["supported", "contradicted", "unresolved"], "contribution");
      bool(a.intervenerHadRoute, "intervenerHadRoute", true);
      return irosFinding(a);
    } },
    "iros.migrationGate": { kind: "check", source: "IROS succession", run: (a) => {
      oneOf(a.kind, SUCCESSION_KINDS, "kind");
      for (const k of ["challenges", "criteria", "capacities", "equivalence", "shapes", "responsibility"]) objs(a[k], k, 200);
      int(a.individuationOpen, 0, 1e6, "individuationOpen");
      return migrationGate(a);
    } },
    "wdt.compute": { kind: "check", source: "Book III \xA72 (WDT)", run: (a) => wdtCompute(wdtParams(a)), aggregate: { terminate: "net present value of the strategy that ends the production line (Book III \xA72), not a dismissal" } },
    // ---- research simulations (offline, deterministic in their seeds)
    "rcs.simulate": { kind: "research_simulation", source: "Book II mechanism comparison", run: (a) => simulate2(rcsConfig(a), "none", { ablation: a.ablation === true, placebo: false, ruleMethods: false, allocation: false }) },
    "integration.compare": { kind: "research_simulation", source: "Book VII \xA78 (synthetic comparison; a research design, not a completed experiment)", run: (a) => compare3(DEFAULT_PARAMS, seedList(int(a.seeds, 1, 16, "seeds", 4))), aggregate: { workerDiscards: "count of discarded contributions in a synthetic population, not a decision about anyone" } },
    "recourse.panel1": { kind: "research_simulation", source: "Recourse After Approval \xA73\u2013\xA77 (independent reimplementation)", run: (a) => panel(seedRange(int(a.seeds, 1, 16, "seeds", 1))) },
    "recourse.panel2": { kind: "research_simulation", source: "Recourse After Approval \xA78\u2013\xA712 (independent reimplementation)", run: (a) => {
      const ps = a.profiles === void 0 ? ["ideal", "joint_stress"] : list(a.profiles, "profiles", PROFILES.length, 1).map((p, i) => oneOf(p, PROFILES, `profiles[${i}]`));
      need(new Set(ps).size === ps.length, "profiles must not repeat");
      const r = secondPanel(seedRange(int(a.seeds, 1, 8, "seeds", 1)), ps);
      return { ...r, book: PANEL2_BOOK };
    } },
    "recourse.sixCase": { kind: "research_simulation", source: "Book I \xA715 illustrative pilot", run: () => sixCase() },
    "guarantee.simulate": { kind: "research_simulation", source: "Book I reserve model (not a real guarantee)", run: (a) => {
      try {
        validate(a);
      } catch (e) {
        throw new InputError(e.message);
      }
      return simulate(a);
    } },
    // bounds are guarantee/sim.ts's own
    "rsrs.accounting": { kind: "research_simulation", source: "Book V \xA712 Table 2", run: () => accountingModel() },
    "rsrs.compare": { kind: "research_simulation", source: "Book V \xA712 (scheduler policies on a keyed instance)", run: (a) => compare(benchmarkInstance(int(a.seed, 1, 1e6, "seed", 1))) },
    "wdt.studyOne": { kind: "research_simulation", source: "Book III \xA711.2 Study I", run: () => ({ result: studyOne(), printed: STUDY_I_EXPECTED }) },
    "protection.studyA": { kind: "research_simulation", source: "Book IV \xA78 Study A", run: () => studyA() }
  };
  function withoutKeys(x, drop) {
    if (!drop.size || !x || typeof x !== "object") return x;
    if (Array.isArray(x)) return x.map((v) => withoutKeys(v, drop));
    return Object.fromEntries(Object.entries(x).filter(([k]) => !drop.has(k)).map(([k, v]) => [k, withoutKeys(v, drop)]));
  }
  var MAX_ARGS = 256 * 1024;
  function nonFinite(x, path = "result") {
    if (typeof x === "number") return Number.isFinite(x) ? null : path;
    if (Array.isArray(x)) {
      for (let i = 0; i < x.length; i++) {
        const p = nonFinite(x[i], `${path}[${i}]`);
        if (p) return p;
      }
      return null;
    }
    if (x && typeof x === "object") {
      for (const [k, v] of Object.entries(x)) {
        const p = nonFinite(v, `${path}.${k}`);
        if (p) return p;
      }
    }
    return null;
  }
  function execute(op, argsJson) {
    const o = OPS[op];
    if (!o) return { ok: false, op, error: "unknown_op" };
    try {
      if ((argsJson ?? "").length > MAX_ARGS) throw new InputError(`the input is larger than ${MAX_ARGS / 1024} KB`);
      let args;
      try {
        args = JSON.parse(argsJson || "{}");
      } catch {
        throw new InputError("the input is not valid JSON");
      }
      need(isObj(args), "the input must be a JSON object");
      const bad = nonFinite(args, "input");
      need(!bad, `${bad} is not a finite number`);
      const result = o.run(args);
      const nf = nonFinite(result);
      if (nf) throw new Error(`non_finite_result at ${nf}`);
      assertNoPersonDecision(withoutKeys(result, new Set(Object.keys(o.aggregate ?? {}))));
      return { ok: true, op, kind: o.kind, source: o.source, engine: ENGINE_VERSION, result };
    } catch (e) {
      if (e instanceof InputError) return { ok: false, op, error: `invalid_input: ${e.message}` };
      return { ok: false, op, error: `engine_error: ${String(e?.message ?? e)}` };
    }
  }
  function run(op, argsJson = "{}") {
    return JSON.stringify(execute(op, argsJson));
  }
  function stable(x) {
    if (Array.isArray(x)) return `[${x.map(stable).join(",")}]`;
    if (x && typeof x === "object") return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${stable(x[k])}`).join(",")}}`;
    return JSON.stringify(x) ?? "null";
  }
  function canonical(op, argsJson = "{}") {
    return stable(execute(op, argsJson));
  }
  return __toCommonJS(entry_exports);
})();
