(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const tiers = [
    ['Common','#b5cedb'], ['Uncommon','#50dc99'], ['Rare','#47b7ff'],
    ['Epic','#c37aff'], ['Legendary','#ffc34e'], ['Mythic','#ff5268']
  ];
  const fields = {pentadbiran:'Pentadbiran', kurikulum:'Kurikulum', hem:'Hal Ehwal Murid', kokurikulum:'Kokurikulum', kelas:'Pengurusan Kelas', aset:'Aset & Kewangan', infrastruktur:'Infrastruktur', komuniti:'Hubungan Komuniti'};
  const crest = 'assets/ui/lambang-sekolah.png?v=2';
  const screens = ['login','pack','count','reveal','collection'];
  let teacher = null, index = 0, flipped = false, soundOn = true, audio = null;
  let opening = false, busy = false;
  function fitTeacherNames() {
    document.querySelectorAll('.teacher-name-fit, #teacher-name').forEach(box => {
      const label = box.querySelector('.teacher-label');
      if (!label || !box.clientWidth) return;
      label.style.fontSize = '';
      label.style.whiteSpace = 'nowrap';
      const style = getComputedStyle(box);
      const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const stars = [...box.querySelectorAll('.teacher-star')];
      const gap = parseFloat(style.columnGap) || 0;
      const available = box.clientWidth - padding - stars.reduce((sum, star) => sum + star.offsetWidth, 0) - gap * stars.length;
      const base = parseFloat(style.fontSize);
      if (label.scrollWidth > available && available > 0) {
        const fitted = base * available / label.scrollWidth;
        label.style.fontSize = Math.max(15, fitted * .98) + 'px';
        if (fitted < 15) label.style.whiteSpace = 'normal';
      }
    });
  }
  function setTeacherName(id, name, withStars = false) {
    const box = $(id);
    const label = document.createElement('span'); label.className = 'teacher-label';
    label.textContent = name.toLocaleUpperCase('ms-MY');
    box.replaceChildren();
    if (withStars) {
      const star = document.createElement('span'); star.className = 'teacher-star';
      star.textContent = '✦'; star.setAttribute('aria-hidden','true');
      box.append(star,label,star.cloneNode(true));
    } else box.append(label);
    requestAnimationFrame(fitTeacherNames);
  }
  let lastViewportWidth = document.documentElement.clientWidth;
  window.addEventListener('resize', () => {
    const width = document.documentElement.clientWidth;
    if (width === lastViewportWidth) return;
    lastViewportWidth = width;
    fitTeacherNames(); scheduleFit();
  });
  function fitCardText() {
    document.querySelectorAll('.task-card').forEach(card => {
      if (!card.clientWidth) return;
      card.querySelectorAll('h3, p').forEach(text => {
        text.style.fontSize = '';
        const initial = parseFloat(getComputedStyle(text).fontSize);
        let size = initial;
        while ((text.scrollHeight > text.clientHeight + 1 || text.scrollWidth > text.clientWidth + 1) && size > initial * .55) {
          size -= .5;
          text.style.fontSize = size + 'px';
        }
      });
    });
  }
  let fitFrame = 0;
  function scheduleFit() {
    cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(fitCardText);
  }
  if (window.ResizeObserver) {
    const widths = new WeakMap();
    const observer = new ResizeObserver(entries => {
      let changed = false;
      for (const entry of entries) {
        const width = Math.round(entry.contentRect.width);
        if (widths.get(entry.target) !== width) {
          widths.set(entry.target, width);
          if (width > 0) changed = true;
        }
      }
      if (changed) scheduleFit();
    });
    observer.observe($('flip-stage'));
    observer.observe($('grid'));
    observer.observe($('modal'));
  }
  function show(name) {
    screens.forEach(id => { $(id).hidden = id !== name; });
    $('exit').hidden = name === 'login';
    $('back-row').hidden = name === 'login';
    window.scrollTo({top:0, behavior:'instant'});
  }
  function tierInfo(level) {
    const i = Math.max(0, tiers.findIndex(t => t[0] === level));
    return {color:tiers[i][1], number:i + 1};
  }
  function soundIcon() {
    $('sound').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9Z"/>' +
      (soundOn ? '<path d="M15 8q5 4 0 8m3-11q8 7 0 14"/>' : '<path d="m16 9 6 6m0-6-6 6"/>') + '</svg>';
    $('sound').setAttribute('aria-label', soundOn ? 'Matikan bunyi' : 'Hidupkan bunyi');
  }
  function audioEngine() {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    primeSyncAudio();
    return audio;
  }
  function play(level = 1) {
    if (!soundOn) return;
    try {
      audioEngine();
      const notes = [0, 4, 7, 12, 16, 19];
      for (let i = 0; i < Math.min(level + 1, 6); i++) {
        const osc = audio.createOscillator(), gain = audio.createGain();
        const start = audio.currentTime + i * .075;
        osc.type = 'sine';
        osc.frequency.value = 440 * Math.pow(2, notes[i] / 12);
        gain.gain.setValueAtTime(0, start);
        const toneGain = Math.min(.18, .09 * toneVolume);
        gain.gain.linearRampToValueAtTime(toneGain, start + .025);
        gain.gain.exponentialRampToValueAtTime(.001, start + .38);
        osc.connect(gain); gain.connect(audio.destination);
        osc.start(start); osc.stop(start + .4);
      }
    } catch (_) { /* Bunyi pilihan jika pelayar menyokongnya. */ }
  }
  let rareAudio = null, rareNodes = [], syncedSource = null;
  const syncFiles = ['pek-plastik.mp3', 'legendary-magic.wav', 'legendary-cinematic-impact.wav', 'mythic-cinematic-v2.wav'];
  const syncBytes = new Map(), syncBuffers = new Map();
  // Load the short effects ahead of the gesture so playback does not wait for the network.
  syncFiles.forEach(file => {
    syncBytes.set(file, fetch('assets/bunyi/' + file).then(r => {
      if (!r.ok) throw new Error('Audio unavailable');
      return r.arrayBuffer();
    }).catch(() => null));
  });
  function prepareSyncAudio() {
    if (!audio) return;
    syncFiles.forEach(file => {
      if (syncBuffers.has(file)) return;
      syncBuffers.set(file, syncBytes.get(file).then(bytes =>
        bytes ? audio.decodeAudioData(bytes.slice(0)) : null
      ).catch(() => null));
    });
  }
  const decodedSync = new Map();
  const soundVolumes = new Map();
  let toneVolume = 1;
  let soundLevelsReady = false;
  function soundLoudness(buffer) {
    const samples = Array.from({length:buffer.numberOfChannels}, (_, i) => buffer.getChannelData(i));
    const block = Math.max(1, Math.round(buffer.sampleRate * .1));
    const energies = [];
    for (let start = 0; start < buffer.length; start += block) {
      const end = Math.min(start + block, buffer.length);
      let sum = 0;
      for (const channel of samples) {
        for (let i = start; i < end; i++) sum += channel[i] * channel[i];
      }
      energies.push(sum / ((end - start) * samples.length));
    }
    const peak = Math.max(...energies);
    if (!peak) return 0;
    const active = energies.filter(e => e >= peak * .01);
    return Math.sqrt(active.reduce((a,b) => a+b, 0) / active.length);
  }
  function primeSyncAudio() {
    prepareSyncAudio();
    syncBuffers.forEach((promise, file) => promise.then(buffer => {
      if (buffer) decodedSync.set(file, buffer);
    }));
    if (soundLevelsReady) return;
    soundLevelsReady = true;
    Promise.all([syncBuffers.get('pek-plastik.mp3'), ...syncBuffers.values()]).then(([reference]) => {
      if (!reference) return;
      const target = soundLoudness(reference);
      if (!target) return;
      for (const [file, buffer] of decodedSync) {
        const loudness = soundLoudness(buffer);
        if (loudness) soundVolumes.set(file, Math.max(.25, Math.min(4, target / loudness)));
      }
      toneVolume = Math.max(.5, Math.min(2, target / .064));
    });
  }
  function stopRareAudio() {
    if (syncedSource) {
      try { syncedSource.stop(); } catch (_) { /* Sudah tamat. */ }
      syncedSource = null;
    }
    if (rareAudio) { rareAudio.pause(); rareAudio = null; }
    rareNodes.forEach(node => node.disconnect()); rareNodes = [];
  }
  function playSyncedFile(file, rate = 1) {
    if (!soundOn) return;
    try {
      const ctx = audioEngine();
      const buffer = decodedSync.get(file);
      if (!buffer) { playFile(file, rate); return; }
      stopRareAudio();
      const source = ctx.createBufferSource(), gain = ctx.createGain(), limiter = ctx.createDynamicsCompressor();
      source.buffer = buffer; source.playbackRate.value = rate; gain.gain.value = 1.45 * (soundVolumes.get(file) || 1);
      limiter.threshold.value = -12; limiter.knee.value = 8; limiter.ratio.value = 4;
      limiter.attack.value = .003; limiter.release.value = .18;
      source.connect(gain); gain.connect(limiter); limiter.connect(ctx.destination);
      rareNodes = [source, gain, limiter]; syncedSource = source;
      source.onended = () => { if (syncedSource === source) stopRareAudio(); };
      source.start(ctx.currentTime);
    } catch (_) { playFile(file, rate); }
  }
  function playFanfare(level) {
    if (!soundOn) return;
    const file = level === 4 ? 'legendary-magic.wav' : level === 6 ? 'mythic-cinematic-v2.wav' : 'legendary-cinematic-impact.wav';
    playSyncedFile(file);
  }
  function playFile(file, rate = 1) {
    if (!soundOn) return;
    stopRareAudio();
    rareAudio = new Audio('assets/bunyi/' + file);
    rareAudio.volume = 1;
    rareAudio.playbackRate = rate;
    try {
      // Local file pages can play audio directly, but Web Audio may silence
      // media elements from opaque file origins.
      if (location.protocol === 'file:') {
        rareAudio.play().catch(() => {});
        return;
      }
      const ctx = audioEngine(), source = ctx.createMediaElementSource(rareAudio);
      const gain = ctx.createGain(), limiter = ctx.createDynamicsCompressor();
      gain.gain.value = 1.45 * (soundVolumes.get(file) || 1);
      limiter.threshold.value = -12; limiter.knee.value = 8;
      limiter.ratio.value = 4; limiter.attack.value = .003; limiter.release.value = .18;
      source.connect(gain); gain.connect(limiter); limiter.connect(ctx.destination);
      rareNodes = [source,gain,limiter];
    } catch (_) { /* Gunakan volum pelayar jika pemprosesan audio tidak tersedia. */ }
    rareAudio.play().catch(() => {});
  }
  $('sound').addEventListener('click', () => { soundOn = !soundOn; soundIcon(); if (soundOn) play(); else stopRareAudio(); });
  soundIcon();
  tiers.forEach(([name, color]) => {
    const item = document.createElement('div');
    item.className = 'legend-item'; item.style.setProperty('--tier', color);
    item.innerHTML = '<span class="gem" aria-hidden="true"></span><span>' + name + '</span>';
    $('legend').append(item);
  });
  function modal(title, content) {
    $('modal-content').replaceChildren();
    const h = document.createElement('h2'); h.textContent = title;
    $('modal-content').append(h, content);
    if (!$('modal').open) $('modal').showModal();
    scheduleFit();
  }
  function paragraph(text) { const p = document.createElement('p'); p.textContent = text; return p; }
  function help() {
    const content = document.createElement('div');
    content.append(
      paragraph('Masukkan nama penuh seperti dalam senarai guru, kemudian masukkan empat digit terakhir IC untuk membuka pek anda.'),
      paragraph('Koyak pek, kemudian balikkan setiap kad. Leret ke kiri atau gunakan butang untuk meneruskan.'),
      paragraph('IC penuh tidak disimpan. PIN menggunakan hash SHA-256 bergaram. Empat digit mudah diteka jika fail awam diperoleh, jadi kaedah ini mempunyai had privasi.')
    );
    modal('Maklumat pratonton', content);
  }
  $('open-collection').addEventListener('click', () => {
    if (!teacher) {
      show('login');
      ($('pin-step').hidden ? $('login-name') : $('pin')).focus();
      return;
    }
    if ($('collection').hidden) collect(true);
  });
  $('close-modal').addEventListener('click', () => $('modal').close());
  $('modal').addEventListener('click', e => { if (e.target === $('modal')) $('modal').close(); });
  function updatePin() {
    $('pin').value = $('pin').value.replace(/\D/g, '').slice(0,4);
    const value = $('pin').value;
    document.querySelectorAll('.pin-boxes i').forEach((el, i) => {
      el.textContent = i < value.length ? '●' : '–';
      el.classList.toggle('filled', i < value.length);
      el.classList.toggle('current', i === value.length);
    });
    $('error').textContent = '';
  }
  $('pin').addEventListener('input', updatePin);
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2,'0')).join('');
  const enc = new TextEncoder();
  function normaliseTeacherName(value) {
    return value.normalize('NFKC').toLocaleUpperCase('ms-MY')
      .replace(/\bBT\b/g, 'BINTI').replace(/[^\p{L}\p{N}]/gu, '');
  }
  for (const name of window.PEK_NAMES || []) {
    const option = document.createElement('option');
    option.value = name; option.textContent = name; $('login-name').append(option);
  }
  function loginStep(pinStep) {
    $('name-step').hidden = pinStep; $('pin-step').hidden = !pinStep;
    $('login-name').disabled = pinStep; $('pin').disabled = !pinStep;
    $('pin').value = ''; updatePin();
    if (pinStep) $('selected-name').textContent = $('login-name').value;
  }
  $('login-name').addEventListener('pointerdown', () => play(2));
  $('login-name').addEventListener('change', () => {
    if ($('login-name').value) play(2);
  });
  $('login-name').addEventListener('keydown', e => {
    if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) play(2);
  });
  $('name-next').addEventListener('click', () => {
    if (!$('login-name').value) { $('login-name').reportValidity(); return; }
    play(2); loginStep(true);
  });
  $('name-back').addEventListener('click', () => { play(2); loginStep(false); });
  loginStep(false);
  async function openRecord(pin) {
    if (!window.crypto?.subtle) throw new Error('Pelayar memerlukan sambungan setempat yang selamat.');
    const records = window.PEK_RECORDS;
    const hashes = await Promise.all(records.map(r => crypto.subtle.digest('SHA-256', enc.encode(r.salt + ':' + pin)).then(hex)));
    const matches = records.filter((record, i) => hashes[i] === record.hash);
    if (!matches.length) return [];
    const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
    return Promise.all(matches.map(async record => {
      const key = await crypto.subtle.deriveKey({name:'PBKDF2', salt:enc.encode(record.salt), iterations:120000, hash:'SHA-256'}, base, {name:'AES-GCM', length:256}, false, ['decrypt']);
      const clear = await crypto.subtle.decrypt({name:'AES-GCM', iv:bytes(record.iv)}, key, bytes(record.data));
      return JSON.parse(new TextDecoder().decode(clear));
    }));
  }
  function enterPack(record) {
    teacher = record;
    $('login-name').value = ''; loginStep(false);
    setTeacherName('teacher-name', teacher.name, true);
    opening = false; $('tear-area').classList.remove('open');
    $('tear-area').style.setProperty('--rip','0px');
    show('pack');
  }
  $('pin-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    if ($('pin-step').hidden) { $('name-next').click(); return; }
    const name = normaliseTeacherName($('login-name').value);
    const pin = $('pin').value;
    if (!name) { $('error').textContent = 'Masukkan nama penuh dahulu.'; return; }
    if (!/^\d{4}$/.test(pin)) { $('error').textContent = 'Masukkan empat digit dahulu.'; return; }
    play(2);
    busy = true;
    try {
      const matches = await openRecord(pin);
      const record = matches.find(item => normaliseTeacherName(item.name) === name);
      if (!record) { $('error').textContent = 'Nama dan PIN tidak sepadan. Sila semak dan cuba lagi.'; return; }
      enterPack(record);
    } catch (err) {
      $('error').textContent = 'Pek tidak dapat dibuka. Gunakan pratonton melalui localhost atau HTTPS.';
    } finally { busy = false; }
  });
  function tear() {
    if (opening || !teacher) return;
    opening = true;
    const currentTeacher = teacher, area = $('tear-area');
    area.querySelector('.pack-rise')?.remove();
    const rise = document.createElement('div'); rise.className = 'pack-rise'; rise.setAttribute('aria-hidden','true');
    for (let i = 0; i < Math.min(3, teacher.cards.length); i++) {
      const card = document.createElement('div'); card.className = 'card-back rising-card';
      card.style.setProperty('--rise-index', i); card.append(backCenter(true)); rise.append(card);
    }
    area.insertBefore(rise, area.querySelector('.foil-top'));
    area.classList.add('open'); playSyncedFile('pek-plastik.mp3', 1.15);
    const tearTime = matchMedia('(prefers-reduced-motion: reduce)').matches ? 150 : 2100;
    setTimeout(() => {
      if (teacher !== currentTeacher || $('pack').hidden) { rise.remove(); return; }
      $('count-title').textContent = teacher.cards.length + ' Kad Tugasan';
      const fan = $('fan'); fan.replaceChildren();
      const n = Math.min(teacher.cards.length, 11);
      for (let i = 0; i < n; i++) {
        const el = document.createElement('div'); el.className = 'card-back';
        el.style.setProperty('--angle', ((i - (n - 1) / 2) * Math.min(5, 45 / Math.max(1,n - 1))) + 'deg');
        el.style.setProperty('--offset', (-Math.abs(i - (n - 1) / 2) * -1.5) + 'px');
        el.style.setProperty('--deal-delay', (i * .035) + 's');
        el.append(backCenter(true));
        fan.append(el);
      }
      show('count');
      rise.remove();
    }, tearTime);
  }
  $('tear').addEventListener('click', tear);
  let drag = null, lastDrag = 0;
  const tearArea = $('tear-area');
  const foilPrint = '<div class="pack-print"><img src="' + crest + '" alt=""><small>BUKU PENGURUSAN</small><b>PEK<br>TUGASAN<br>2027</b></div>';
  tearArea.querySelectorAll('.foil').forEach(el => { el.innerHTML = foilPrint; });
  tearArea.addEventListener('pointerdown', e => {
    if (opening) return;
    drag = {x:e.clientX, y:e.clientY}; tearArea.setPointerCapture(e.pointerId);
  });
  tearArea.addEventListener('pointermove', e => {
    if (!drag) return;
    const distance = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
    if (distance > 2) tearArea.classList.add('ripping');
    tearArea.style.setProperty('--rip', Math.min(distance / 3, 26) + 'px');
    if (distance > 65) { drag = null; lastDrag = Date.now(); tear(); }
  });
  tearArea.addEventListener('pointerup', () => {
    if (drag) { drag = null; tearArea.style.setProperty('--rip','0px'); tear(); }
    tearArea.classList.remove('ripping');
  });
  tearArea.addEventListener('pointercancel', () => { drag = null; tearArea.classList.remove('ripping'); tearArea.style.setProperty('--rip','0px'); });
  tearArea.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tear(); } });
  function backCenter(mystery = false) {
    const el = document.createElement('div'); el.className = 'back-center';
    const img = document.createElement('img'); img.src = crest; img.alt = '';
    const text = document.createElement('span'); text.textContent = 'PEK TUGASAN 2027';
    if (mystery) {
      el.classList.add('mystery-center');
      const frame = document.createElement('div'); frame.className = 'crest-frame';
      frame.innerHTML = '<svg viewBox="0 0 120 142" preserveAspectRatio="none" aria-hidden="true"><path d="M60 3 Q84 12 113 13 L112 81 Q110 116 60 139 Q10 116 8 81 L7 13 Q36 12 60 3Z" fill="#651d2c" fill-opacity=".55" stroke="#eab964" stroke-width="2.4"/><path d="M60 8 Q83 17 108 18 L107 81 Q104 111 60 133 Q16 111 13 81 L12 18 Q37 17 60 8Z" fill="none" stroke="#ffda86" stroke-width=".9"/></svg>';
      frame.append(img); el.append(frame,text);
    } else el.append(img,text);
    return el;
  }
  function makeCard(card) {
    const tier = tierInfo(card.level);
    const el = document.createElement('article'); el.className = 'task-card';
    el.style.setProperty('--tier', tier.color);
    const meta = document.createElement('div'); meta.className = 'card-meta';
    const level = document.createElement('span'); level.textContent = '✦ ' + card.level;
    const stars = document.createElement('span'); stars.className = 'stars'; stars.textContent = '★'.repeat(tier.number);
    meta.append(level,stars);
    const title = document.createElement('h3');
    const parts = card.title.split(/\s+(?:dalam\s+)?Jawatankuasa\s+/i);
    const parenthesis = card.title.indexOf('(');
    const role = document.createElement('span'); role.className = 'role-title';
    role.textContent = parenthesis >= 0 ? card.title.slice(0, parenthesis).trim() : parts[0];
    title.append(role);
    const detail = parenthesis >= 0 ? card.title.slice(parenthesis).trim() :
      (parts.length === 2 ? 'JK ' + parts[1] : '');
    if (detail) {
      const subtitle = document.createElement('span'); subtitle.className = 'committee-title';
      subtitle.textContent = detail; title.append(subtitle);
    }
    const artFrame = document.createElement('div'); artFrame.className = 'art-frame';
    const art = document.createElement('img'); art.className = 'art'; art.src = 'assets/bidang/' + card.field + '.webp?v=2'; art.alt = 'Ilustrasi ' + fields[card.field];
    artFrame.append(art);
    const field = document.createElement('div'); field.className = 'field-label'; field.textContent = fields[card.field].toUpperCase();
    const unit = document.createElement('div'); unit.className = 'card-unit';
    unit.textContent = card.unit || (parts.length === 2 ? 'JK ' + parts[1] : '—');
    const foot = document.createElement('div'); foot.className = 'card-footer';
    const school = document.createElement('span'); const logo = document.createElement('img'); logo.src = crest; logo.alt = '';
    school.append(logo, document.createTextNode('SMK Convent Klang'));
    const edition = document.createElement('div'); edition.className = 'edition-info';
    const reference = document.createElement('span');
    reference.textContent = 'Rujukan: ' + card.reference.replace(/\bp\.\s*/gi, 'm/s ');
    const year = document.createElement('span'); year.textContent = 'Edisi 2027';
    edition.append(reference,year); foot.append(school,edition);
    el.append(meta,title,artFrame,field,unit,foot);
    return el;
  }
  function burst(level, color = null) {
    const tier = tierInfo(level);
    const count = tier.number * 5;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span'); el.className = 'spark'; el.textContent = i % 3 ? '✦' : '✧';
      const angle = i * Math.PI * 2 / count;
      const distance = 65 + Math.random() * 135;
      el.style.setProperty('--tier',color || tier.color);
      el.style.setProperty('--dx',Math.cos(angle) * distance + 'px');
      el.style.setProperty('--dy',Math.sin(angle) * distance + 'px');
      el.style.fontSize = (9 + Math.random() * 16) + 'px';
      $('sparks').append(el); setTimeout(() => el.remove(), 900);
    }
  }
  let energyId = 0;
  function screenPower(level) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const card = $('flip-stage').getBoundingClientRect();
    const x = card.left + card.width/2, y = card.top + card.height/2;
    const w = innerWidth, h = innerHeight, radius = Math.hypot(w,h);
    const id = 'screen-energy-' + (++energyId);
    const layer = document.createElement('div');
    layer.className = 'screen-power ' + level.toLowerCase();
    layer.setAttribute('aria-hidden','true');
    layer.style.setProperty('--flash',tierInfo(level).color);
    layer.style.setProperty('--ox',x+'px'); layer.style.setProperty('--oy',y+'px');
    const rays = [], bolts = [], n = level === 'Mythic' ? 64 : 48;
    const point = (r,a) => (x+Math.cos(a)*r).toFixed(1)+' '+(y+Math.sin(a)*r).toFixed(1);
    for (let i=0;i<n;i++) {
      const a = i*Math.PI*2/n;
      rays.push('<path d="M'+point(30,a)+' L'+point(radius,a-.025)+' L'+point(radius,a+.018)+'Z"/>');
      if (i%4 === 0) {
        bolts.push('<path d="M'+point(90,a)+' L'+point(radius*.29,a+.06)+' L'+point(radius*.25,a-.03)+' L'+point(radius*.48,a+.04)+' L'+point(radius*.44,a-.02)+' L'+point(radius*.85,a)+'"/>');
      }
    }
    layer.innerHTML = '<svg viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none">' +
      '<defs><radialGradient id="'+id+'" gradientUnits="userSpaceOnUse" cx="'+x+'" cy="'+y+'" r="'+radius*.78+'">' +
      '<stop offset="0" stop-color="white"/><stop offset=".24" stop-color="var(--flash)"/><stop offset="1" stop-color="var(--flash)" stop-opacity="0"/></radialGradient>' +
      '<mask id="'+id+'-mask"><rect width="'+w+'" height="'+h+'" fill="white"/><rect x="'+card.left+'" y="'+card.top+'" width="'+card.width+'" height="'+card.height+'" rx="15" fill="black"/></mask></defs>' +
      '<g mask="url(#'+id+'-mask)"><g class="screen-rays" fill="url(#'+id+')">'+rays.join('')+'</g>' +
      '<g class="screen-bolts">'+bolts.join('')+'</g></g></svg>';
    document.body.append(layer);
    setTimeout(() => layer.remove(),2600);
  }
  function rareReveal(level) {
    const stage = $('flip-stage');
    const mythic = level === 'Mythic';
    const id = 'energy-' + (++energyId);
    const effect = document.createElement('div');
    effect.className = 'rare-reveal ' + (mythic ? 'mythic' : level === 'Epic' ? 'epic' : 'legendary');
    effect.setAttribute('aria-hidden', 'true');
    const rays = [], bolts = [];
    const count = mythic ? 42 : 32;
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      const point = (r, angle) => [300 + Math.cos(angle) * r, 350 + Math.sin(angle) * r].map(n => n.toFixed(1)).join(' ');
      const length = 320 + (i % 4) * 24;
      rays.push('<path d="M' + point(92,a) + ' L' + point(length,a - .018 - (i % 3) * .008) + ' L' + point(length,a + .018) + 'Z"/>');
      if (i % 4 === 0) {
        bolts.push('<path d="M' + point(140,a) + ' L' + point(196,a + .045) + ' L' + point(184,a - .025) + ' L' + point(250,a + .035) + ' L' + point(230,a - .02) + ' L' + point(length,a) + '"/>');
      }
    }
    effect.innerHTML = '<svg class="energy-rays" viewBox="0 0 600 700" preserveAspectRatio="none">' +
      '<defs><radialGradient id="' + id + '"><stop offset="0" stop-color="white"/><stop offset=".45" stop-color="var(--flash)"/><stop offset="1" stop-color="var(--flash)" stop-opacity="0"/></radialGradient>' +
      '<mask id="' + id + '-mask"><rect width="600" height="700" fill="white"/><rect x="133" y="117" width="334" height="466" rx="15" fill="black"/></mask></defs>' +
      '<g mask="url(#' + id + '-mask)"><g class="ray-fan" fill="url(#' + id + ')">' + rays.join('') + '</g>' +
      '<g class="energy-bolts">' + bolts.join('') + '</g></g></svg>' +
      '<div class="energy-ring"></div><div class="energy-ring second"></div><div class="energy-card-glow"></div>';
    for (let i = 0; i < (mythic ? 48 : 34); i++) {
      const particle = document.createElement('i'); particle.className = 'energy-particle';
      const a = i * Math.PI * 2 / (mythic ? 48 : 34);
      const distance = 110 + Math.random() * 120;
      particle.style.setProperty('--ex', Math.cos(a) * distance + 'px');
      particle.style.setProperty('--ey', Math.sin(a) * distance + 'px');
      particle.style.setProperty('--wait', (Math.random() * .2) + 's');
      effect.append(particle);
    }
    stage.append(effect);
    screenPower(level);
    setTimeout(() => effect.remove(), 2600);
  }
  function prepareCard() {
    flipped = false;
    const card = teacher.cards[index];
    $('progress').textContent = 'Kad ' + (index + 1) + ' daripada ' + teacher.cards.length;
    $('reveal-title').textContent = 'Kad Misteri';
    const inner = document.createElement('div'); inner.className = 'flip-inner';
    const back = document.createElement('div'); back.className = 'flip-side back card-back'; back.append(backCenter(true));
    const front = makeCard(card); front.classList.add('flip-side','front');
    inner.append(back,front); $('flip-stage').replaceChildren(inner);
    scheduleFit();
    $('advance').textContent = 'Balikkan kad  ⟳';
    $('reveal-hint').textContent = 'Ketik untuk melihat tugasan';
  }
  $('arrange').addEventListener('click', () => { index = 0; prepareCard(); show('reveal'); play(2); });
  let flying = false;
  function syncCardImpact(inner, card) {
    const started = performance.now();
    const impact = () => {
      if (!flipped || !inner.isConnected || $('reveal').hidden) return;
      const transform = getComputedStyle(inner).transform;
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const faceVisible = transform !== 'none' && new DOMMatrixReadOnly(transform).m11 <= 0;
      if (!reduced && !faceVisible && performance.now() - started < 900) {
        requestAnimationFrame(impact); return;
      }
      // Match the sound and light burst to the moment the front face becomes visible.
      // The existing Epic/Legendary sound assignment is retained.
      playSyncedFile(card.level === 'Epic' ? 'legendary-magic.wav' : 'legendary-cinematic-impact.wav');
      rareReveal(card.level);
      if (card.level === 'Epic') burst('Legendary', tierInfo('Epic').color);
      else burst(card.level);
    };
    requestAnimationFrame(impact);
  }
  async function advance() {
    if (!teacher || busy || flying) return;
    if (!flipped) {
      flipped = true;
      const card = teacher.cards[index];
      $('flip-stage').firstElementChild.classList.add('flipped');
      $('reveal-title').textContent = card.level;
      $('advance').textContent = index === teacher.cards.length - 1 ? 'Lihat koleksi  →' : 'Kad seterusnya  →';
      $('reveal-hint').textContent = index === teacher.cards.length - 1 ? 'Semua kad telah dibuka' : 'Leret ke kiri atau tekan kad seterusnya';
      if (card.level === 'Epic') {
        syncCardImpact($('flip-stage').firstElementChild, card);
      } else if (card.level === 'Legendary') {
        syncCardImpact($('flip-stage').firstElementChild, card);
      } else if (card.level === 'Mythic') {
        playFanfare(tierInfo(card.level).number); rareReveal(card.level); burst(card.level);
      } else { play(tierInfo(card.level).number); burst(card.level); }
      return;
    }
    stopRareAudio();
    if (index + 1 < teacher.cards.length) {
      const stage = $('flip-stage');
      if (!Element.prototype.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        index++; prepareCard(); play(); return;
      }
      flying = true;
      const rect = stage.getBoundingClientRect();
      const outgoing = stage.cloneNode(true);
      outgoing.removeAttribute('id');
      outgoing.setAttribute('aria-hidden','true');
      outgoing.querySelectorAll('.rare-reveal').forEach(el => el.remove());
      Object.assign(outgoing.style, {position:'fixed', left:rect.left+'px', top:rect.top+'px',
        width:rect.width+'px', height:rect.height+'px', margin:'0', zIndex:'8', pointerEvents:'none'});
      document.body.append(outgoing);
      index++; prepareCard(); play();
      const exit = outgoing.animate([
        {transform:'translate3d(0,0,0) rotate(0deg)', opacity:1},
        {transform:'translate3d(-115vw,-2vh,0) rotate(-7deg)', opacity:0}
      ], {duration:620, easing:'cubic-bezier(.25,.65,.25,1)', fill:'both'});
      const enter = stage.animate([
        {transform:'translate3d(35vw,0,0) scale(.97)', opacity:0},
        {transform:'translate3d(0,0,0) scale(1)', opacity:1}
      ], {duration:560, delay:60, easing:'cubic-bezier(.2,.7,.25,1)', fill:'both'});
      try { await Promise.all([exit.finished, enter.finished]); } catch (_) { /* Animasi dibatalkan. */ }
      finally { exit.cancel(); enter.cancel(); outgoing.remove(); flying = false; }
      return;
    }
    collect();
  }
  $('advance').addEventListener('click', advance);
  $('flip-stage').addEventListener('click', () => { if (!flipped) advance(); });
  $('flip-stage').addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); advance(); }
  });
  let swipe = null;
  $('flip-stage').addEventListener('touchstart', e => { swipe = e.changedTouches[0].clientX; }, {passive:true});
  $('flip-stage').addEventListener('touchend', e => {
    if (swipe !== null && swipe - e.changedTouches[0].clientX > 55 && flipped) advance();
    swipe = null;
  }, {passive:true});
  function collect(direct = false) {
    $('collection-name').textContent = teacher.name.toLocaleUpperCase('ms-MY');
    $('collection-count').textContent = teacher.cards.length + ' kad tugasan · mengikut bidang';
    const grid = $('grid'); grid.replaceChildren(); grid.classList.remove('flight');
    const order = Object.keys(fields);
    let i = 0, previous = null;
    [...teacher.cards].sort((a,b) => order.indexOf(a.field) - order.indexOf(b.field)).forEach(card => {
      if (card.field !== previous) {
        const heading = document.createElement('h3'); heading.className = 'group-heading';
        heading.textContent = fields[card.field]; grid.append(heading); previous = card.field;
      }
      const el = makeCard(card); el.tabIndex = 0; el.setAttribute('role','button');
      el.setAttribute('aria-label','Lihat ' + card.title);
      el.style.setProperty('--delay', Math.min(i, 12) * .045 + 's');
      const open = () => {
        const wrap = document.createElement('div'), detail = makeCard(card);
        const row = document.createElement('div'); row.className = 'card-download-row';
        const button = document.createElement('button'); button.type = 'button';
        button.className = 'card-download'; button.textContent = 'Muat Turun';
        row.append(button); wrap.append(detail,row);
        modal('Butiran tugasan',wrap);
        const syncFont = () => {
          const font = getComputedStyle(detail.querySelector('.card-footer'));
          button.style.fontFamily = font.fontFamily; button.style.fontSize = font.fontSize;
          button.style.fontWeight = font.fontWeight;
        };
        requestAnimationFrame(syncFont);
        const resize = new ResizeObserver(syncFont); resize.observe(detail);
        $('modal').addEventListener('close', () => resize.disconnect(), {once:true});
        button.addEventListener('click', async () => {
          button.disabled = true;
          try {
            const filename = card.title.replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'') + '.png';
            await window.simpanKadPNG(detail,filename);
          } catch (_) {
            button.textContent = 'Cuba lagi';
          } finally { button.disabled = false; }
        });
      };
      el.addEventListener('click',open);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      grid.append(el); i++;
    });
    const origin = $('flip-stage').getBoundingClientRect();
    show('collection'); play(5);
    if (!direct && origin.width > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches && Element.prototype.animate) {
      [...grid.querySelectorAll('.task-card')].forEach((target, n) => {
        const dest = target.getBoundingClientRect();
        const copy = target.cloneNode(true);
        copy.removeAttribute('tabindex'); copy.removeAttribute('role');
        Object.assign(copy.style, {position:'fixed', pointerEvents:'none', zIndex:'8',
          left:origin.left + 'px', top:origin.top + 'px', width:origin.width + 'px',
          height:origin.height + 'px', transformOrigin:'top left', overflow:'hidden'});
        document.body.append(copy);
        const dx = dest.left - origin.left, dy = Math.min(dest.top, innerHeight - 70) - origin.top;
        const animation = copy.animate([
          {transform:'translate(0,0) scale(1)', opacity:.95},
          {transform:'translate(' + dx + 'px,' + dy + 'px) scale(' + dest.width/origin.width + ')', opacity:0}
        ], {duration:650, delay:Math.min(n,15)*28, easing:'cubic-bezier(.2,.7,.3,1)', fill:'both'});
        animation.onfinish = () => copy.remove();
      });
    }
    grid.classList.add('flight');
    scheduleFit();
  }
  function reset() {
    stopRareAudio();
    teacher = null; index = 0; flipped = false; opening = false;
    $('grid').replaceChildren(); $('flip-stage').replaceChildren(); $('fan').replaceChildren();
    $('teacher-name').textContent = ''; $('login-name').value = ''; loginStep(false); show('login');
  }
  $('exit').addEventListener('click', reset);
  $('restart').addEventListener('click', reset);
  $('back-link').addEventListener('click', e => {
    e.preventDefault();
    if (!$('pack').hidden) {
      stopRareAudio();
      $('login-name').value = teacher?.name || '';
      teacher = null; opening = false;
      loginStep(true);
      show('login'); return;
    }
    if (!$('count').hidden) {
      opening = false;
      $('tear-area').classList.remove('open');
      $('tear-area').querySelector('.pack-rise')?.remove();
      show('pack'); return;
    }
    if (!$('reveal').hidden) {
      if (flying) return;
      stopRareAudio();
      if (flipped) { prepareCard(); return; }
      if (index > 0) {
        index--; prepareCard();
        flipped = true;
        $('flip-stage').firstElementChild.classList.add('flipped');
        $('reveal-title').textContent = teacher.cards[index].level;
        $('advance').textContent = index === teacher.cards.length - 1 ? 'Lihat koleksi  →' : 'Kad seterusnya  →';
        $('reveal-hint').textContent = 'Leret ke kiri atau tekan kad seterusnya';
        return;
      }
      show('count'); return;
    }
    if (!$('collection').hidden && teacher) {
      index = teacher.cards.length - 1;
      prepareCard();
      flipped = true;
      $('flip-stage').firstElementChild.classList.add('flipped');
      $('reveal-title').textContent = teacher.cards[index].level;
      $('advance').textContent = 'Lihat koleksi  →';
      $('reveal-hint').textContent = 'Semua kad telah dibuka';
      show('reveal');
    }
  });
  show('login');
})();
