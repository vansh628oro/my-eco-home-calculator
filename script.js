/* =====================================================================
   Eco Home Log — Shared State, Calculator Engine, Animated Bars & Chat
   Equal credit: CMR School, Kundapally & ORO | Powered by oroindia.com
   Pure vanilla JavaScript (no Vite, no frameworks).
   ===================================================================== */

(function () {
  'use strict';

  var STORAGE_STATE = 'eco_home_log_state_v2';
  var STORAGE_SAVED = 'eco_home_log_saved_v2';
  var STORAGE_CHAT = 'eco_home_log_chat_v2';

  var CURRENCY = {
    INR: { symbol: '₹', powerRate: 7.5, waterRatePer1000L: 28, mult: 1 },
    USD: { symbol: '$', powerRate: 0.16, waterRatePer1000L: 2.4, mult: 0.012 }
  };

  var DEFAULT_STATE = {
    currency: 'INR',
    occupants: 4,
    areaSqFt: 1450,
    climate: 'hot', // mild | hot | humid | cool
    // Power controls
    monthlyKwh: 420,
    ledShare: 60, // %
    acHoursPerDay: 5,
    acTempC: 23, // 18..28
    solarKw: 0,
    fanStandbyCare: false,
    // Water controls
    showerMins: 9,
    lowFlowTap: false,
    bucketBathDays: 2, // days per week per household member shift
    coldWashPct: 40,
    rainwaterTankL: 0, // 0..10000
    greywaterReuse: false,
    // Daily habits tally on index.html
    habits: {
      unplug: false,
      ac25: false,
      shortShower: false,
      coldWash: false,
      daylight: false
    },
    // Lab upgrades toggled
    labUpgrades: {
      solar: true,
      led: true,
      ac25: false,
      aerators: true,
      rainwater: true,
      solarWh: false
    }
  };

  var PRESETS = {
    typical: {
      label: 'Typical Family Home',
      patch: {
        occupants: 4, areaSqFt: 1450, climate: 'hot',
        monthlyKwh: 420, ledShare: 60, acHoursPerDay: 5, acTempC: 23, solarKw: 0, fanStandbyCare: false,
        showerMins: 9, lowFlowTap: false, bucketBathDays: 2, coldWashPct: 40, rainwaterTankL: 0, greywaterReuse: false
      }
    },
    summer: {
      label: 'Peak Summer Cooling',
      patch: {
        occupants: 4, areaSqFt: 1700, climate: 'hot',
        monthlyKwh: 640, ledShare: 50, acHoursPerDay: 9, acTempC: 21, solarKw: 0, fanStandbyCare: false,
        showerMins: 11, lowFlowTap: false, bucketBathDays: 0, coldWashPct: 30, rainwaterTankL: 0, greywaterReuse: false
      }
    },
    monsoon: {
      label: 'Monsoon Rainwater Saver',
      patch: {
        occupants: 4, areaSqFt: 1450, climate: 'humid',
        monthlyKwh: 320, ledShare: 90, acHoursPerDay: 3, acTempC: 25, solarKw: 2, fanStandbyCare: true,
        showerMins: 7, lowFlowTap: true, bucketBathDays: 4, coldWashPct: 80, rainwaterTankL: 5000, greywaterReuse: true
      }
    },
    netzero: {
      label: 'Target Green Home',
      patch: {
        occupants: 4, areaSqFt: 1500, climate: 'hot',
        monthlyKwh: 260, ledShare: 100, acHoursPerDay: 4, acTempC: 26, solarKw: 4, fanStandbyCare: true,
        showerMins: 5, lowFlowTap: true, bucketBathDays: 5, coldWashPct: 90, rainwaterTankL: 6000, greywaterReuse: true
      }
    }
  };

  var LAB_UPGRADES = [
    {
      id: 'solar',
      type: 'power',
      tag: 'Power · Generation',
      title: '3 kW Rooftop Solar Panels',
      desc: 'Generates ~360 kWh per month on a sunlit terrace or pitched roof.',
      costINR: 165000,
      apply: function (s) { s.solarKw = Math.max(s.solarKw, 3); }
    },
    {
      id: 'led',
      type: 'power',
      tag: 'Power · Lighting',
      title: '100% LED Bulbs & BLDC Fans',
      desc: 'Replaces older fluorescent/filament bulbs and cuts fan wattage by half.',
      costINR: 8500,
      apply: function (s) { s.ledShare = 100; s.fanStandbyCare = true; }
    },
    {
      id: 'ac25',
      type: 'power',
      tag: 'Power · Cooling',
      title: 'Inverter AC Set to 25°C',
      desc: 'Raising cooling setpoint by each degree saves roughly 6% of AC electricity.',
      costINR: 1200,
      apply: function (s) { s.acTempC = Math.max(s.acTempC, 25); }
    },
    {
      id: 'aerators',
      type: 'water',
      tag: 'Water · Fixtures',
      title: 'Low-Flow Tap Aerators',
      desc: 'Mixes air into water flow so taps and showers use ~35% less water.',
      costINR: 1800,
      apply: function (s) { s.lowFlowTap = true; s.showerMins = Math.min(s.showerMins, 6); }
    },
    {
      id: 'rainwater',
      type: 'water',
      tag: 'Water · Harvesting',
      title: '5,000 L Rainwater Recharge Pit',
      desc: 'Captures monsoon roof runoff for garden use and groundwater recharge.',
      costINR: 18000,
      apply: function (s) { s.rainwaterTankL = Math.max(s.rainwaterTankL, 5000); }
    },
    {
      id: 'solarWh',
      type: 'water',
      tag: 'Water & Power',
      title: 'Solar Water Heater + Greywater',
      desc: 'Cuts geyser electricity and recycles mild rinse water for plants.',
      costINR: 28000,
      apply: function (s) { s.greywaterReuse = true; s.coldWashPct = Math.max(s.coldWashPct, 85); }
    }
  ];

  var SCHEMATIC_PARTS = {
    solar: {
      title: 'Rooftop Solar Array',
      stat: '~120 kWh / mo per 1 kW',
      tip: 'South-facing panels on a clear roof reduce daytime grid draw and directly shrink your monthly bill.'
    },
    ac: {
      title: 'AC & Ceiling Fan Zone',
      stat: '6% saved per +1°C setpoint',
      tip: 'Running your AC at 25–26°C alongside a ceiling fan feels just as cool while saving significant electricity.'
    },
    rain: {
      title: 'Rainwater Barrel & Pit',
      stat: 'Up to 4,000–6,000 L / mo seasonal avg',
      tip: 'A 1,000 sq ft roof collects roughly 2,800 L of water from just 30 mm of rainfall.'
    },
    tap: {
      title: 'Low-Flow Tap & Shower',
      stat: '~35% water saved immediately',
      tip: 'Simple screw-on aerators cost very little and save thousands of litres every year without hurting wash comfort.'
    },
    led: {
      title: 'LED Lighting & Standby Plugs',
      stat: '80% less power than old bulbs',
      tip: 'Switching off TV boxes, microwave displays, and phone chargers at the wall avoids hidden standby drain.'
    }
  };

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_STATE);
      if (!raw) return deepClone(DEFAULT_STATE);
      var parsed = JSON.parse(raw);
      return Object.assign(deepClone(DEFAULT_STATE), parsed, {
        habits: Object.assign({}, DEFAULT_STATE.habits, parsed.habits || {}),
        labUpgrades: Object.assign({}, DEFAULT_STATE.labUpgrades, parsed.labUpgrades || {})
      });
    } catch (e) {
      return deepClone(DEFAULT_STATE);
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_STATE, JSON.stringify(state));
    } catch (e) { /* ignore */ }
  }

  function loadSavedList() {
    try {
      var raw = localStorage.getItem(STORAGE_SAVED);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveSavedList(list) {
    try {
      localStorage.setItem(STORAGE_SAVED, JSON.stringify(list));
    } catch (e) { /* ignore */ }
  }

  var state = loadState();

  /* ---------------- Core Eco Calculation Engine ---------------- */
  function calculateMetrics(s) {
    var cur = CURRENCY[s.currency] || CURRENCY.INR;
    var climateFactor = s.climate === 'hot' ? 1.18 : s.climate === 'humid' ? 1.08 : s.climate === 'cool' ? 0.92 : 1.0;

    // Baseline unoptimized comparison home of similar size & occupants
    var baselineMonthlyKwh = Math.max(260, Math.round(
      s.monthlyKwh * 1.12 +
      s.occupants * 28 +
      (s.acHoursPerDay * 26 * climateFactor)
    ));
    var baselineMonthlyWaterL = Math.round(s.occupants * 165 * 30); // ~165 L/person/day unoptimized

    // Power adjustments
    var ledSavingsKwh = ((s.ledShare - 30) / 70) * 62;
    var acPenaltyKwh = Math.max(0, 25 - s.acTempC) * s.acHoursPerDay * 4.8 * climateFactor;
    var acRewardKwh = Math.max(0, s.acTempC - 25) * s.acHoursPerDay * 3.8 * climateFactor;
    var standbySavingsKwh = s.fanStandbyCare ? 28 : 0;
    var habitPowerBonus =
      (s.habits.unplug ? 14 : 0) +
      (s.habits.ac25 ? 24 : 0) +
      (s.habits.daylight ? 16 : 0) +
      (s.habits.coldWash ? 10 : 0);
    var solarGenKwh = s.solarKw * 120; // ~120 kWh/kW/month solar average

    var grossDemandKwh = Math.max(
      95,
      s.monthlyKwh +
      (s.acHoursPerDay * 21 * climateFactor) +
      acPenaltyKwh - acRewardKwh -
      Math.max(0, ledSavingsKwh) -
      standbySavingsKwh -
      habitPowerBonus
    );
    var netMonthlyKwh = Math.max(15, grossDemandKwh - solarGenKwh);
    var powerSavedKwh = Math.max(0, baselineMonthlyKwh - netMonthlyKwh);
    var powerSavedPct = Math.min(96, Math.round((powerSavedKwh / Math.max(1, baselineMonthlyKwh)) * 100));

    // Water calculations (Litres per month)
    var showerLpm = s.lowFlowTap ? 6.2 : 9.8;
    var showerMonthL = s.occupants * s.showerMins * showerLpm * 30;
    // Bucket bath saves ~55% vs standard shower on those days
    var bucketSavingL = s.occupants * (s.bucketBathDays / 7) * 30 * (s.showerMins * showerLpm * 0.52);
    var otherHomeWaterL = s.occupants * (s.lowFlowTap ? 62 : 84) * 30;
    var coldWashPumpL = (s.coldWashPct / 100) * 180;
    var habitWaterBonusL =
      (s.habits.shortShower ? s.occupants * 28 * 30 : 0) +
      (s.habits.coldWash ? 240 : 0);

    var grossWaterL = Math.max(
      s.occupants * 65 * 30,
      showerMonthL + otherHomeWaterL - bucketSavingL - coldWashPumpL - habitWaterBonusL
    );
    var rainwaterOffsetL = s.rainwaterTankL > 0 ? Math.min(s.rainwaterTankL * 0.55, grossWaterL * 0.34) : 0;
    var greywaterOffsetL = s.greywaterReuse ? grossWaterL * 0.14 : 0;
    var netMonthlyWaterL = Math.max(s.occupants * 38 * 30, grossWaterL - rainwaterOffsetL - greywaterOffsetL);

    var waterSavedL = Math.max(0, baselineMonthlyWaterL - netMonthlyWaterL);
    var waterSavedPct = Math.min(92, Math.round((waterSavedL / Math.max(1, baselineMonthlyWaterL)) * 100));

    // Water-energy nexus: pumping 1,000 L uses ~0.6 kWh
    var pumpKwhSaved = (waterSavedL / 1000) * 0.6;
    var totalPowerSavedKwh = powerSavedKwh + pumpKwhSaved;

    // Bills & Carbon (Indian CEA average ~0.71 kg CO2/kWh residential factor)
    var monthlyBill = netMonthlyKwh * cur.powerRate + (netMonthlyWaterL / 1000) * cur.waterRatePer1000L;
    var monthlySavingsMoney = totalPowerSavedKwh * cur.powerRate + (waterSavedL / 1000) * cur.waterRatePer1000L;
    var annualCo2SavedKg = Math.round(totalPowerSavedKwh * 12 * 0.71);
    var annualCo2HomeKg = Math.round(netMonthlyKwh * 12 * 0.71);

    // Overall eco rating label (plain words, no fake scoreboards)
    var avgSaved = (powerSavedPct + waterSavedPct) / 2;
    var statusLabel = avgSaved >= 52 ? 'Strong Saver' : avgSaved >= 28 ? 'Steady Progress' : 'High Potential';

    return {
      currency: cur,
      baselineMonthlyKwh: Math.round(baselineMonthlyKwh),
      netMonthlyKwh: Math.round(netMonthlyKwh),
      powerSavedKwh: Math.round(totalPowerSavedKwh),
      powerSavedPct: powerSavedPct,
      solarGenKwh: Math.round(solarGenKwh),
      baselineMonthlyWaterL: Math.round(baselineMonthlyWaterL),
      netMonthlyWaterL: Math.round(netMonthlyWaterL),
      waterSavedL: Math.round(waterSavedL),
      waterSavedPct: waterSavedPct,
      rainwaterOffsetL: Math.round(rainwaterOffsetL),
      monthlyBill: monthlyBill,
      monthlySavingsMoney: monthlySavingsMoney,
      annualSavingsMoney: monthlySavingsMoney * 12,
      annualCo2SavedKg: annualCo2SavedKg,
      annualCo2HomeKg: annualCo2HomeKg,
      statusLabel: statusLabel,
      treesEq: Math.max(1, Math.round(annualCo2SavedKg / 21.8))
    };
  }

  function fmtMoney(val, cur) {
    var c = cur || CURRENCY[state.currency] || CURRENCY.INR;
    return c.symbol + Math.round(val).toLocaleString();
  }

  /* ---------------- Smooth Number Animation Helper ---------------- */
  var counterFrames = new WeakMap();
  function animateNumber(el, target, formatter) {
    if (!el) return;
    var prev = Number(el.getAttribute('data-val'));
    if (isNaN(prev)) prev = target;
    if (Math.abs(prev - target) < 0.5) {
      el.textContent = formatter(target);
      el.setAttribute('data-val', String(target));
      return;
    }
    var oldFrame = counterFrames.get(el);
    if (oldFrame) cancelAnimationFrame(oldFrame);
    var start = performance.now();
    var dur = 420;
    function tick(now) {
      var t = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - t, 3);
      var current = prev + (target - prev) * eased;
      el.textContent = formatter(current);
      if (t < 1) {
        counterFrames.set(el, requestAnimationFrame(tick));
      } else {
        el.setAttribute('data-val', String(target));
      }
    }
    counterFrames.set(el, requestAnimationFrame(tick));
  }

  function pulseBar(el) {
    if (!el) return;
    el.classList.remove('is-pulsing');
    void el.offsetWidth;
    el.classList.add('is-pulsing');
    setTimeout(function () { el.classList.remove('is-pulsing'); }, 350);
  }

  /* ---------------- Update All Live Displays Across Pages ---------------- */
  function syncGlobalReadouts() {
    var m = calculateMetrics(state);

    // Animated bars (width)
    document.querySelectorAll('[data-bar="power-pct"]').forEach(function (el) {
      el.style.width = Math.max(4, m.powerSavedPct) + '%';
      pulseBar(el);
    });
    document.querySelectorAll('[data-bar="water-pct"]').forEach(function (el) {
      el.style.width = Math.max(4, m.waterSavedPct) + '%';
      pulseBar(el);
    });
    document.querySelectorAll('[data-tank="power"]').forEach(function (el) {
      el.style.height = Math.max(6, m.powerSavedPct) + '%';
    });
    document.querySelectorAll('[data-tank="water"]').forEach(function (el) {
      el.style.height = Math.max(6, m.waterSavedPct) + '%';
    });

    // Animated text numbers
    document.querySelectorAll('[data-num="power-kwh"]').forEach(function (el) {
      animateNumber(el, m.powerSavedKwh, function (v) { return Math.round(v).toLocaleString() + ' kWh'; });
    });
    document.querySelectorAll('[data-num="power-pct"]').forEach(function (el) {
      animateNumber(el, m.powerSavedPct, function (v) { return Math.round(v) + '%'; });
    });
    document.querySelectorAll('[data-num="water-l"]').forEach(function (el) {
      animateNumber(el, m.waterSavedL, function (v) { return Math.round(v).toLocaleString() + ' L'; });
    });
    document.querySelectorAll('[data-num="water-pct"]').forEach(function (el) {
      animateNumber(el, m.waterSavedPct, function (v) { return Math.round(v) + '%'; });
    });
    document.querySelectorAll('[data-num="bill-month"]').forEach(function (el) {
      animateNumber(el, m.monthlyBill, function (v) { return fmtMoney(v, m.currency); });
    });
    document.querySelectorAll('[data-num="save-year"]').forEach(function (el) {
      animateNumber(el, m.annualSavingsMoney, function (v) { return fmtMoney(v, m.currency); });
    });
    document.querySelectorAll('[data-num="co2-saved"]').forEach(function (el) {
      animateNumber(el, m.annualCo2SavedKg, function (v) { return Math.round(v).toLocaleString() + ' kg'; });
    });
    document.querySelectorAll('[data-text="status"]').forEach(function (el) {
      el.textContent = m.statusLabel;
    });
    document.querySelectorAll('[data-text="trees"]').forEach(function (el) {
      el.textContent = m.treesEq + ' mature trees / yr';
    });
    document.querySelectorAll('[data-text="power-ratio"]').forEach(function (el) {
      el.textContent = m.netMonthlyKwh.toLocaleString() + ' kWh used vs ' + m.baselineMonthlyKwh.toLocaleString() + ' kWh typical';
    });
    document.querySelectorAll('[data-text="water-ratio"]').forEach(function (el) {
      el.textContent = m.netMonthlyWaterL.toLocaleString() + ' L used vs ' + m.baselineMonthlyWaterL.toLocaleString() + ' L typical';
    });
    document.querySelectorAll('[data-text="solar-note"]').forEach(function (el) {
      el.textContent = m.solarGenKwh > 0 ? m.solarGenKwh.toLocaleString() + ' kWh solar/mo' : 'No rooftop solar';
    });
    document.querySelectorAll('[data-text="rain-note"]').forEach(function (el) {
      el.textContent = m.rainwaterOffsetL > 0 ? m.rainwaterOffsetL.toLocaleString() + ' L harvested/mo' : 'No rainwater tank';
    });
  }

  /* ---------------- INDEX.HTML: Schematic + Habits ---------------- */
  function initIndexPage() {
    var titleEl = document.getElementById('hs-title');
    var statEl = document.getElementById('hs-stat');
    var tipEl = document.getElementById('hs-tip');
    var spots = document.querySelectorAll('.hotspot[data-part]');
    if (spots.length && titleEl) {
      var selectPart = function (key) {
        var info = SCHEMATIC_PARTS[key];
        if (!info) return;
        spots.forEach(function (sp) {
          sp.classList.toggle('is-selected', sp.getAttribute('data-part') === key);
        });
        titleEl.textContent = info.title;
        statEl.textContent = info.stat;
        tipEl.textContent = info.tip;
      };
      spots.forEach(function (sp) {
        sp.addEventListener('click', function () { selectPart(sp.getAttribute('data-part')); });
        sp.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            selectPart(sp.getAttribute('data-part'));
          }
        });
      });
      selectPart('solar');
    }

    var habitBoxes = document.querySelectorAll('input[data-habit]');
    if (habitBoxes.length) {
      var updateCount = function () {
        var count = 0;
        habitBoxes.forEach(function (cb) {
          var key = cb.getAttribute('data-habit');
          var checked = Boolean(state.habits[key]);
          cb.checked = checked;
          if (cb.closest('.habit-item')) {
            cb.closest('.habit-item').classList.toggle('is-done', checked);
          }
          if (checked) count++;
        });
        var tally = document.getElementById('habit-tally');
        if (tally) tally.textContent = count + ' of ' + habitBoxes.length + ' active';
      };
      habitBoxes.forEach(function (cb) {
        cb.addEventListener('change', function () {
          state.habits[cb.getAttribute('data-habit')] = cb.checked;
          saveState(state);
          updateCount();
          syncGlobalReadouts();
        });
      });
      updateCount();
    }
  }

  /* ---------------- AUDIT.HTML: Full Worksheet ---------------- */
  function initAuditPage() {
    var tabBtns = document.querySelectorAll('.group-tab[data-group]');
    var panels = document.querySelectorAll('.control-group[data-panel]');
    if (!tabBtns.length) return;

    tabBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var g = btn.getAttribute('data-group');
        tabBtns.forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        panels.forEach(function (p) { p.classList.toggle('is-active', p.getAttribute('data-panel') === g); });
      });
    });

    // Currency buttons
    var curBtns = document.querySelectorAll('[data-currency]');
    curBtns.forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-currency') === state.currency);
      b.addEventListener('click', function () {
        state.currency = b.getAttribute('data-currency');
        curBtns.forEach(function (x) { x.classList.toggle('is-active', x === b); });
        saveState(state);
        syncGlobalReadouts();
      });
    });

    function bindInput(id, key, formatFn, isFloat) {
      var el = document.getElementById(id);
      var out = document.getElementById(id + '-out');
      if (!el) return;
      el.value = state[key];
      if (out && formatFn) out.textContent = formatFn(state[key]);
      el.addEventListener('input', function () {
        var v = el.tagName === 'SELECT' ? el.value : (isFloat ? parseFloat(el.value) : parseInt(el.value, 10));
        state[key] = v;
        if (out && formatFn) out.textContent = formatFn(v);
        saveState(state);
        syncGlobalReadouts();
      });
    }

    function bindSwitch(id, key) {
      var btn = document.getElementById(id);
      if (!btn) return;
      btn.setAttribute('aria-checked', state[key] ? 'true' : 'false');
      btn.addEventListener('click', function () {
        state[key] = !state[key];
        btn.setAttribute('aria-checked', state[key] ? 'true' : 'false');
        saveState(state);
        syncGlobalReadouts();
      });
    }

    bindInput('in-occupants', 'occupants', function (v) { return v + (v === 1 ? ' person' : ' people'); });
    bindInput('in-area', 'areaSqFt', function (v) { return Number(v).toLocaleString() + ' sq ft'; });
    bindInput('in-climate', 'climate');
    bindInput('in-kwh', 'monthlyKwh', function (v) { return v + ' kWh / mo'; });
    bindInput('in-led', 'ledShare', function (v) { return v + '% LEDs'; });
    bindInput('in-ac-hrs', 'acHoursPerDay', function (v) { return v + ' hrs / day'; });
    bindInput('in-ac-temp', 'acTempC', function (v) { return v + '°C'; });
    bindInput('in-solar', 'solarKw', function (v) { return v === 0 ? 'None' : v + ' kW'; }, true);
    bindSwitch('sw-fan', 'fanStandbyCare');

    bindInput('in-shower', 'showerMins', function (v) { return v + ' min'; });
    bindInput('in-bucket', 'bucketBathDays', function (v) { return v + ' days / wk'; });
    bindInput('in-cold', 'coldWashPct', function (v) { return v + '% cold'; });
    bindInput('in-rain', 'rainwaterTankL', function (v) { return v === 0 ? 'None' : Number(v).toLocaleString() + ' L'; });
    bindSwitch('sw-lowflow', 'lowFlowTap');
    bindSwitch('sw-greywater', 'greywaterReuse');

    // Reset button
    var resetBtn = document.getElementById('btn-reset-audit');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state = deepClone(DEFAULT_STATE);
        saveState(state);
        location.reload();
      });
    }

    // Save snapshot log
    var saveBtn = document.getElementById('btn-save-log');
    var nameInput = document.getElementById('log-name');
    var notice = document.getElementById('audit-notice');
    var tbody = document.getElementById('saved-logs-body');

    function renderLogs() {
      if (!tbody) return;
      var list = loadSavedList();
      if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="muted">No audit logs saved yet. Click "Save Snapshot" above to compare entries.</td></tr>';
        return;
      }
      tbody.innerHTML = '';
      list.forEach(function (item, idx) {
        var tr = document.createElement('tr');
        var res = calculateMetrics(item.state);
        tr.innerHTML =
          '<td><strong>' + escapeHtml(item.name) + '</strong><br><span class="small muted">' + escapeHtml(item.date) + '</span></td>' +
          '<td class="num">' + res.powerSavedPct + '% (' + res.powerSavedKwh + ' kWh)</td>' +
          '<td class="num">' + res.waterSavedPct + '% (' + res.waterSavedL.toLocaleString() + ' L)</td>' +
          '<td class="num">' + fmtMoney(res.monthlyBill, res.currency) + '/mo</td>' +
          '<td class="num">' + res.annualCo2SavedKg.toLocaleString() + ' kg/yr</td>' +
          '<td class="num"><button class="btn btn-sm" data-load="' + idx + '">Load</button> <button class="btn btn-sm" data-del="' + idx + '">Del</button></td>';
        tbody.appendChild(tr);
      });
      tbody.querySelectorAll('[data-load]').forEach(function (b) {
        b.addEventListener('click', function () {
          var l = loadSavedList();
          var entry = l[parseInt(b.getAttribute('data-load'), 10)];
          if (entry) {
            state = Object.assign(deepClone(DEFAULT_STATE), entry.state);
            saveState(state);
            location.reload();
          }
        });
      });
      tbody.querySelectorAll('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          var l = loadSavedList();
          l.splice(parseInt(b.getAttribute('data-del'), 10), 1);
          saveSavedList(l);
          renderLogs();
        });
      });
    }

    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        var label = (nameInput && nameInput.value.trim()) ? nameInput.value.trim() : ('Home Audit ' + new Date().toLocaleDateString());
        var list = loadSavedList();
        list.unshift({
          name: label,
          date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
          state: deepClone(state)
        });
        saveSavedList(list.slice(0, 8));
        if (nameInput) nameInput.value = '';
        if (notice) notice.textContent = 'Saved "' + label + '" to your browser logbook.';
        renderLogs();
      });
    }

    // Download .txt report
    var dlBtn = document.getElementById('btn-download-txt');
    if (dlBtn) {
      dlBtn.addEventListener('click', function () {
        var m = calculateMetrics(state);
        var txt = [
          'ECO HOME LOG — AUDIT SUMMARY',
          'Credited equally to CMR School, Kundapally & ORO',
          'Powered by oroindia.com',
          '--------------------------------------------',
          'Date: ' + new Date().toLocaleDateString(),
          'Occupants: ' + state.occupants + ' | Area: ' + state.areaSqFt + ' sq ft | Climate: ' + state.climate,
          '',
          'POWER SAVINGS: ' + m.powerSavedKwh + ' kWh/month (' + m.powerSavedPct + '% vs typical home)',
          'WATER SAVINGS: ' + m.waterSavedL.toLocaleString() + ' L/month (' + m.waterSavedPct + '% vs typical home)',
          'SOLAR OFFSET: ' + m.solarGenKwh + ' kWh/month',
          'RAINWATER OFFSET: ' + m.rainwaterOffsetL.toLocaleString() + ' L/month',
          'EST. MONTHLY BILL: ' + fmtMoney(m.monthlyBill, m.currency),
          'EST. ANNUAL SAVINGS: ' + fmtMoney(m.annualSavingsMoney, m.currency),
          'EST. CO2 AVOIDED: ' + m.annualCo2SavedKg.toLocaleString() + ' kg/year (~' + m.treesEq + ' trees)'
        ].join('\n');
        var blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'eco-home-log-audit.txt';
        a.click();
        URL.revokeObjectURL(url);
      });
    }

    var printBtn = document.getElementById('btn-print-audit');
    if (printBtn) {
      printBtn.addEventListener('click', function () { window.print(); });
    }

    renderLogs();
  }

  /* ---------------- LAB.HTML: Upgrade Simulator & Before/After Bars ---------------- */
  function initLabPage() {
    var grid = document.getElementById('upgrade-grid');
    if (!grid) return;

    function computeLabResult() {
      var base = calculateMetrics(state);
      var afterState = deepClone(state);
      var totalCostINR = 0;

      LAB_UPGRADES.forEach(function (u) {
        if (state.labUpgrades[u.id]) {
          u.apply(afterState);
          totalCostINR += u.costINR;
        }
      });

      var after = calculateMetrics(afterState);
      var cur = CURRENCY[state.currency] || CURRENCY.INR;
      var totalCostDisplay = totalCostINR * cur.mult;
      var extraPowerSaved = Math.max(0, base.netMonthlyKwh - after.netMonthlyKwh);
      var extraWaterSaved = Math.max(0, base.netMonthlyWaterL - after.netMonthlyWaterL);
      var annualExtraSave = Math.max(0, (after.annualSavingsMoney - base.annualSavingsMoney));
      var paybackYrs = annualExtraSave > 10 ? (totalCostDisplay / annualExtraSave) : null;

      // Update animated comparison bars
      var pMax = Math.max(100, base.netMonthlyKwh, after.netMonthlyKwh, base.baselineMonthlyKwh);
      var wMax = Math.max(1000, base.netMonthlyWaterL, after.netMonthlyWaterL, base.baselineMonthlyWaterL);

      var bPowBar = document.getElementById('lab-bar-p-before');
      var aPowBar = document.getElementById('lab-bar-p-after');
      var bWatBar = document.getElementById('lab-bar-w-before');
      var aWatBar = document.getElementById('lab-bar-w-after');

      if (bPowBar) bPowBar.style.width = Math.max(6, (base.netMonthlyKwh / pMax) * 100) + '%';
      if (aPowBar) {
        aPowBar.style.width = Math.max(5, (after.netMonthlyKwh / pMax) * 100) + '%';
        pulseBar(aPowBar);
      }
      if (bWatBar) bWatBar.style.width = Math.max(6, (base.netMonthlyWaterL / wMax) * 100) + '%';
      if (aWatBar) {
        aWatBar.style.width = Math.max(5, (after.netMonthlyWaterL / wMax) * 100) + '%';
        pulseBar(aWatBar);
      }

      setText('lab-p-before', base.netMonthlyKwh.toLocaleString() + ' kWh/mo');
      setText('lab-p-after', after.netMonthlyKwh.toLocaleString() + ' kWh/mo');
      setText('lab-w-before', base.netMonthlyWaterL.toLocaleString() + ' L/mo');
      setText('lab-w-after', after.netMonthlyWaterL.toLocaleString() + ' L/mo');

      animateNumber(document.getElementById('lab-gain-kwh'), extraPowerSaved, function (v) { return '+' + Math.round(v).toLocaleString() + ' kWh/mo'; });
      animateNumber(document.getElementById('lab-gain-l'), extraWaterSaved, function (v) { return '+' + Math.round(v).toLocaleString() + ' L/mo'; });
      animateNumber(document.getElementById('lab-cost'), totalCostDisplay, function (v) { return fmtMoney(v, cur); });
      setText('lab-payback', paybackYrs === null ? '—' : paybackYrs.toFixed(1) + ' yrs');

      // 10-year projection rows
      var projBody = document.getElementById('lab-proj-body');
      if (projBody) {
        projBody.innerHTML = '';
        [1, 3, 5, 10].forEach(function (yr) {
          var powSavedTot = Math.round(extraPowerSaved * 12 * yr);
          var watSavedTot = Math.round(extraWaterSaved * 12 * yr);
          var moneySavedTot = annualExtraSave * yr * (1 + (yr - 1) * 0.02);
          var co2Tot = Math.round(powSavedTot * 0.71);
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td><strong>Year ' + yr + '</strong></td>' +
            '<td class="num">' + powSavedTot.toLocaleString() + ' kWh</td>' +
            '<td class="num">' + watSavedTot.toLocaleString() + ' L</td>' +
            '<td class="num">' + co2Tot.toLocaleString() + ' kg</td>' +
            '<td class="num"><strong>' + fmtMoney(moneySavedTot, cur) + '</strong></td>';
          projBody.appendChild(tr);
        });
      }
    }

    function renderCards() {
      grid.innerHTML = '';
      var cur = CURRENCY[state.currency] || CURRENCY.INR;
      LAB_UPGRADES.forEach(function (u) {
        var on = Boolean(state.labUpgrades[u.id]);
        var card = document.createElement('div');
        card.className = 'upgrade-card' + (u.type === 'water' ? ' is-water' : '') + (on ? ' is-on' : '');
        card.setAttribute('role', 'checkbox');
        card.setAttribute('aria-checked', on ? 'true' : 'false');
        card.setAttribute('tabindex', '0');
        card.innerHTML =
          '<div>' +
            '<div class="upgrade-head">' +
              '<span class="upgrade-tag">' + escapeHtml(u.tag) + '</span>' +
              '<span class="upgrade-check">' + (on ? '✓' : '') + '</span>' +
            '</div>' +
            '<h3 style="margin-top:8px;font-size:1.05rem;">' + escapeHtml(u.title) + '</h3>' +
            '<p class="small muted" style="margin:0;">' + escapeHtml(u.desc) + '</p>' +
          '</div>' +
          '<div class="meta-line" style="border-top:1px dashed var(--rule);padding-top:8px;">' +
            '<strong>Est. ' + fmtMoney(u.costINR * cur.mult, cur) + '</strong>' +
            '<span>' + (on ? 'Included in simulation' : 'Click to add') + '</span>' +
          '</div>';
        var toggle = function () {
          state.labUpgrades[u.id] = !state.labUpgrades[u.id];
          saveState(state);
          renderCards();
          computeLabResult();
        };
        card.addEventListener('click', toggle);
        card.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            toggle();
          }
        });
        grid.appendChild(card);
      });
    }

    // Presets
    var presetBtns = document.querySelectorAll('[data-preset]');
    presetBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var p = PRESETS[b.getAttribute('data-preset')];
        if (!p) return;
        Object.assign(state, p.patch);
        saveState(state);
        syncGlobalReadouts();
        computeLabResult();
        var note = document.getElementById('lab-preset-note');
        if (note) note.textContent = 'Loaded preset: ' + p.label + '. Notice the live power & water bars shifting.';
      });
    });

    var applyBtn = document.getElementById('btn-apply-lab');
    if (applyBtn) {
      applyBtn.addEventListener('click', function () {
        LAB_UPGRADES.forEach(function (u) {
          if (state.labUpgrades[u.id]) u.apply(state);
        });
        saveState(state);
        syncGlobalReadouts();
        computeLabResult();
        var note = document.getElementById('lab-preset-note');
        if (note) note.textContent = 'Applied selected upgrades directly to your saved Home Audit!';
      });
    }

    renderCards();
    computeLabResult();
  }

  /* ---------------- Eco Doubt & Thought Chat (Global Drawer + Inline Dock) ---------------- */
  function loadChatHistory() {
    try {
      var raw = localStorage.getItem(STORAGE_CHAT);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return [
      {
        role: 'bot',
        text: 'Hello! I am the Eco Home Log Helper. Share any doubt about power bills, water saving, solar panels, school projects, or your own eco thoughts — I will reply using your live home numbers.'
      }
    ];
  }

  function saveChatHistory(msgs) {
    try {
      localStorage.setItem(STORAGE_CHAT, JSON.stringify(msgs.slice(-30)));
    } catch (e) { /* ignore */ }
  }

  function generateEcoAnswer(rawText) {
    var q = rawText.toLowerCase().trim();
    var m = calculateMetrics(state);
    var cur = m.currency;

    if (/^(hi|hello|hey|namaste|good morning|good evening)/.test(q)) {
      return 'Hello! Right now your home log shows ' + m.powerSavedKwh + ' kWh/mo power saved (' + m.powerSavedPct + '%) and ' + m.waterSavedL.toLocaleString() + ' L/mo water saved (' + m.waterSavedPct + '%). What doubt or thought would you like to talk through?';
    }
    if (q.includes('my ') && (q.includes('save') || q.includes('bill') || q.includes('score') || q.includes('result') || q.includes('how am i') || q.includes('status'))) {
      return 'Here is your live snapshot:\n• Power saved: ' + m.powerSavedKwh + ' kWh/mo (' + m.powerSavedPct + '%)\n• Water saved: ' + m.waterSavedL.toLocaleString() + ' L/mo (' + m.waterSavedPct + '%)\n• Est. monthly bill: ' + fmtMoney(m.monthlyBill, cur) + '\n• CO₂ avoided: ' + m.annualCo2SavedKg.toLocaleString() + ' kg/yr (~' + m.treesEq + ' trees).\nTry opening lab.html to test upgrades on top of this baseline!';
    }
    if (q.includes('solar') || q.includes('panel') || q.includes('roof') || q.includes('expensive')) {
      return 'Good thought — rooftop solar has a higher upfront cost, yet a 3 kW system typically generates ~360 kWh/month on a sunny roof. In many Indian states, residential rooftop subsidies reduce net cost significantly, bringing payback down to ~4–6 years while running clean for 25+ years. Start with LEDs & AC at 25°C first if you want zero-cost savings today.';
    }
    if (q.includes('water') || q.includes('rain') || q.includes('shower') || q.includes('bucket') || q.includes('aerator') || q.includes('tap') || q.includes('greywater')) {
      return 'Every 1,000 litres of water saved also avoids about 0.6 kWh of electric pump power! Right now your home saves ' + m.waterSavedL.toLocaleString() + ' L/mo. The fastest wins are:\n1. Screw-on low-flow aerators (~35% less flow)\n2. Trimming showers to 5–6 minutes or using bucket baths a few days a week\n3. Monsoon rainwater harvesting from roof downpipes for garden & recharge pits.';
    }
    if (q.includes('ac') || q.includes('air condition') || q.includes('cool') || q.includes('temp') || q.includes('fan') || q.includes('24') || q.includes('25') || q.includes('26')) {
      return 'Raising your AC temperature by just 1°C saves roughly 6% of cooling electricity. Setting it to 25°C or 26°C while running a ceiling fan feels equally comfortable because moving air cools skin directly. Your audit currently has AC set at ' + state.acTempC + '°C for ' + state.acHoursPerDay + ' hrs/day.';
    }
    if (q.includes('led') || q.includes('light') || q.includes('bulb') || q.includes('standby') || q.includes('unplug') || q.includes('charger')) {
      return 'LED bulbs use up to 80% less electricity than incandescent lamps and stay cooler (less extra heat for your AC to fight!). Switching off TV set-top boxes, microwaves, and chargers at the wall socket prevents quiet phantom standby power — worth ~20–30 kWh/month in a typical family home.';
    }
    if (q.includes('forget') || q.includes('family') || q.includes('habit') || q.includes('kid') || q.includes('start') || q.includes('first') || q.includes('easy') || q.includes('biggest')) {
      return 'That is a very real thought — habits stick best when they are effortless:\n• Put simple sticky labels near AC & geyser switches ("25°C" / "15 min")\n• Swap physical hardware once (aerators + LEDs) so savings happen automatically even when someone forgets\n• Track weekly progress on the Home page 5-habit tally together as a family or class!';
    }
    if (q.includes('cmr') || q.includes('kundapally') || q.includes('oro') || q.includes('credit') || q.includes('school') || q.includes('about') || q.includes('who made')) {
      return 'This Eco Home Log project is credited equally to CMR School, Kundapally and ORO, and is powered by oroindia.com. You can visit the About & Credits page (about.html) to view the full partnership details and calculation formulas.';
    }
    if (q.includes('co2') || q.includes('carbon') || q.includes('tree') || q.includes('formula') || q.includes('calculate') || q.includes('math')) {
      return 'Our formulas use transparent residential averages:\n• Power CO₂ factor: 0.71 kg CO₂e per kWh saved\n• Mature tree offset: ~21.8 kg CO₂e absorbed per year\n• Water-energy link: ~0.6 kWh pumping energy per 1,000 L\n• Solar yield: ~120 kWh/month per 1 kW array.\nAt your current settings, you avoid ' + m.annualCo2SavedKg.toLocaleString() + ' kg CO₂e every year.';
    }
    if (q.includes('compost') || q.includes('waste') || q.includes('plastic') || q.includes('recycle') || q.includes('garden')) {
      return 'Great eco thought! Kitchen wet-waste composting keeps organic matter out of landfills (cutting methane emissions) and creates rich soil for balcony or school terrace gardens — especially effective when watered using collected rainwater or mild rinse greywater.';
    }
    if (q.includes('thank') || q.includes('nice') || q.includes('great') || q.includes('awesome') || q.includes('cool')) {
      return 'Glad that helped! Feel free to test another "what-if" in the Savings Lab (lab.html) or drop any new thought or doubt here anytime.';
    }
    // Thoughtful general fallback tied to live user numbers
    return 'Thank you for sharing that thought! Looking at your current Eco Home Log (' + m.powerSavedPct + '% power saved, ' + m.waterSavedPct + '% water saved), small consistent steps make a measurable difference over a year — right now you are on pace to save ' + fmtMoney(m.annualSavingsMoney, cur) + ' annually.\n\nTry asking me specifically about: solar panels, AC temperature, rainwater harvesting, LEDs, family habits, CO₂ formulas, or CMR School & ORO credits.';
  }

  function mountChatContainer(containerEl, promptsEl, formEl, inputEl, messagesState, onBroadcast) {
    function render() {
      containerEl.innerHTML = '';
      messagesState.forEach(function (msg) {
        var div = document.createElement('div');
        div.className = 'chat-msg ' + msg.role;
        var label = document.createElement('span');
        label.className = 'chat-msg-meta';
        label.textContent = msg.role === 'user' ? 'You' : 'Eco Helper';
        var body = document.createElement('span');
        body.textContent = msg.text;
        div.appendChild(label);
        div.appendChild(body);
        containerEl.appendChild(div);
      });
      containerEl.scrollTop = containerEl.scrollHeight;
    }

    function send(text) {
      var trimmed = (text || '').trim();
      if (!trimmed) return;
      messagesState.push({ role: 'user', text: trimmed });
      var reply = generateEcoAnswer(trimmed);
      messagesState.push({ role: 'bot', text: reply });
      saveChatHistory(messagesState);
      onBroadcast();
    }

    if (promptsEl) {
      var starters = [
        'How are my savings?',
        'Is solar worth it?',
        'Best water saving tip?',
        'AC temperature rule',
        'Family forgets lights'
      ];
      promptsEl.innerHTML = '';
      starters.forEach(function (label) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'prompt-chip';
        b.textContent = label;
        b.addEventListener('click', function () { send(label); });
        promptsEl.appendChild(b);
      });
    }

    if (formEl && inputEl) {
      formEl.addEventListener('submit', function (ev) {
        ev.preventDefault();
        send(inputEl.value);
        inputEl.value = '';
      });
    }

    return render;
  }

  function initChatSystem() {
    var messages = loadChatHistory();
    var renderers = [];
    function broadcast() {
      renderers.forEach(function (fn) { fn(); });
    }

    // Build global floating chat button + drawer dynamically on every page
    var fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'chat-fab no-print';
    fab.setAttribute('aria-expanded', 'false');
    fab.setAttribute('aria-controls', 'eco-chat-drawer');
    fab.textContent = 'Ask Doubts & Thoughts';

    var drawer = document.createElement('aside');
    drawer.id = 'eco-chat-drawer';
    drawer.className = 'chat-drawer no-print';
    drawer.setAttribute('aria-label', 'Eco Home Doubt and Thought Chat');
    drawer.innerHTML =
      '<div class="chat-drawer-head">' +
        '<div><strong style="display:block;font-size:0.95rem;">Doubts & Thoughts Chat</strong><span style="font-size:0.75rem;opacity:0.85;">Live helper for your Eco Home Log</span></div>' +
        '<div style="display:flex;gap:6px;">' +
          '<button type="button" class="chat-close" id="chat-clear-btn">Clear</button>' +
          '<button type="button" class="chat-close" id="chat-close-btn">Close</button>' +
        '</div>' +
      '</div>' +
      '<div class="chat-messages" id="drawer-chat-msgs"></div>' +
      '<div class="chat-prompts" id="drawer-chat-prompts"></div>' +
      '<form class="chat-form" id="drawer-chat-form">' +
        '<label for="drawer-chat-input" class="sr-only">Ask a doubt or share a thought</label>' +
        '<input type="text" id="drawer-chat-input" placeholder="Ask a doubt or share a thought..." maxlength="260" autocomplete="off" />' +
        '<button type="submit" class="btn btn-power btn-sm">Send</button>' +
      '</form>';

    document.body.appendChild(fab);
    document.body.appendChild(drawer);

    var openDrawer = function (open) {
      drawer.classList.toggle('is-open', open);
      fab.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        var inp = document.getElementById('drawer-chat-input');
        if (inp) setTimeout(function () { inp.focus(); }, 100);
      }
    };

    fab.addEventListener('click', function () {
      openDrawer(!drawer.classList.contains('is-open'));
    });
    drawer.querySelector('#chat-close-btn').addEventListener('click', function () { openDrawer(false); });
    drawer.querySelector('#chat-clear-btn').addEventListener('click', function () {
      messages.length = 0;
      messages.push({
        role: 'bot',
        text: 'Chat cleared! Ask me any new doubt about your water, power, solar, or eco-home thoughts.'
      });
      saveChatHistory(messages);
      broadcast();
    });

    renderers.push(mountChatContainer(
      drawer.querySelector('#drawer-chat-msgs'),
      drawer.querySelector('#drawer-chat-prompts'),
      drawer.querySelector('#drawer-chat-form'),
      drawer.querySelector('#drawer-chat-input'),
      messages,
      broadcast
    ));

    // Inline chat dock if present on page (e.g. about.html)
    var inlineMsgs = document.getElementById('inline-chat-msgs');
    if (inlineMsgs) {
      renderers.push(mountChatContainer(
        inlineMsgs,
        document.getElementById('inline-chat-prompts'),
        document.getElementById('inline-chat-form'),
        document.getElementById('inline-chat-input'),
        messages,
        broadcast
      ));
    }

    // Any button on the page with [data-open-chat] opens the chat drawer
    document.querySelectorAll('[data-open-chat]').forEach(function (btn) {
      btn.addEventListener('click', function () { openDrawer(true); });
    });

    broadcast();
  }

  function setText(id, val) {
    var el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  document.addEventListener('DOMContentLoaded', function () {
    initIndexPage();
    initAuditPage();
    initLabPage();
    initChatSystem();
    syncGlobalReadouts();
  });
})();
