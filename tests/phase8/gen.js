/* in-page generator of test briefings (deterministic). Exposes window.GEN.make({ minutes, scenes, speakers, videos, density }) */
window.GEN = {
  make: async function (o) {
    const S = TBE.schema, U = TBE.util, app = TBE.app, rnd = U.rng(o.seed || 77);
    const L = Math.round(o.minutes * 60);
    // one long placeholder recording (non-speech), cut into many clips later
    const lines = []; let t = 0.5, v = 0;
    while (t < L - 3) { const d = 1.5 + rnd() * 5; lines.push({ at: t, dur: d, voice: v % 3 }); t += d + 0.4 + rnd() * 2.5; v++; }
    const wav = TBE.audio.dialogueSignal(L, lines);
    const res = await TBE.io.importFiles(app, [new File([wav], 'gen-dialogue-' + o.minutes + 'min.wav', { type: 'audio/wav' })]);
    const audioId = res[0].id;
    const vids = [];
    const cctv = await (await fetch(TBE.DemoAssets.cctvWebm)).blob();
    for (let i = 0; i < (o.videos || 0); i++) {
      const id = 'med_genvid' + i + '_' + (o.seed || 77);
      await TBE.Storage.saveMedia({ id, blob: cctv.slice(0, cctv.size, 'video/webm'), name: 'cam-' + i + '.webm', mime: 'video/webm', kind: 'video', size: cctv.size, w: 480, h: 270, duration: 12 });
      vids.push(id);
    }
    const p = S.newProject('PERF ' + o.minutes + ' min');
    p.settings.duration = L;
    p.media[audioId] = { id: audioId, name: 'gen.wav', kind: 'audio', mime: 'audio/wav', duration: L };
    vids.forEach((id, i) => { p.media[id] = { id, name: 'cam-' + i + '.webm', kind: 'video', mime: 'video/webm', w: 480, h: 270, duration: 12 }; });
    p.media[TBE.Demo.MAP_ID] = { id: TBE.Demo.MAP_ID, name: 'map.jpg', kind: 'image', mime: 'image/jpeg', w: 2400, h: 1500 };
    const spk = []; for (let i = 0; i < (o.speakers || 3); i++) spk.push(S.newSpeaker({ name: 'SPEAKER ' + (i + 1), callsign: 'S' + (i + 1), color: ['#d9c48f', '#8fb4e0', '#9fcf8a', '#c98a7a'][i % 4], look: i === 1 ? { layout: 'compact', w: 620, h: 150 } : i === 2 ? { layout: 'minimal', w: 560, h: 92 } : {} }));
    p.speakers = spk;
    const hud = S.newElement('scene', { name: 'HUD', startVisible: true, persistent: true });
    const comms = S.newElement('comms', { name: 'Comms', parentId: hud.id, startVisible: true });
    const title = S.newElement('text', { name: 'Title', parentId: hud.id, space: 'screen', x: 60, y: 60, w: 1300, h: 76, text: 'PERFORMANCE TEST', size: 64, weight: 700 });
    const els = [hud, comms, title], evs = [], targets = [];
    const scenes = [];
    for (let s = 0; s < o.scenes; s++) {
      const sc = S.newElement('scene', { name: 'Scene ' + (s + 1), startVisible: s === 0, reveal: 'cascade', stagger: 0.05, transition: { type: ['scan', 'dip', 'interference', 'signal'][s % 4], dur: 0.8, amount: 0.8, color: '#000000', ease: 'inOutCubic' } });
      scenes.push(sc); els.push(sc);
      const map = S.newElement('map', { name: 'Map ' + (s + 1), parentId: sc.id, mediaId: TBE.Demo.MAP_ID, x: -240, y: -210, w: 2400, h: 1500, scale: 1.2 });
      els.push(map);
      const per = o.density || 10;
      for (let k = 0; k < per; k++) {
        const r = rnd();
        let el;
        if (r < 0.35) el = S.newElement('marker', { name: 'M' + s + '-' + k, parentId: map.id, startVisible: false, x: 200 + rnd() * 2000, y: 150 + rnd() * 1200, radius: 40 + rnd() * 40, shape: ['circle', 'target', 'pin', 'square'][k % 4], label: 'POINT ' + k });
        else if (r < 0.55) el = S.newElement('arrow', { name: 'R' + s + '-' + k, parentId: map.id, startVisible: false, points: [[300 + rnd() * 800, 300 + rnd() * 600], [900 + rnd() * 600, 400 + rnd() * 600], [1500 + rnd() * 600, 500 + rnd() * 600]], curve: 0.6 });
        else if (r < 0.7) el = S.newElement('outline', { name: 'O' + s + '-' + k, parentId: map.id, startVisible: false, x: 300 + rnd() * 1600, y: 200 + rnd() * 1000, w: 200, h: 160 });
        else if (r < 0.85) el = S.newElement('text', { name: 'T' + s + '-' + k, parentId: sc.id, startVisible: false, space: 'screen', x: 1300, y: 200 + (k % 8) * 70, w: 560, h: 60, text: 'DATA LINE ' + k, size: 30, font: 'IBM Plex Mono' });
        else { const vid = vids.length ? vids[k % vids.length] : null; el = S.newElement('media', { name: 'V' + s + '-' + k, parentId: sc.id, startVisible: false, space: 'screen', mediaId: vid, x: 1250, y: 560, w: 560, h: 340, video: { loop: true, rate: 1, inPoint: 0, outPoint: 0, offset: 0, hold: true, autoplay: false, mute: true, volume: 1 }, fx: k % 2 ? { vhs: { on: true, amount: 0.5 } } : {} }); }
        els.push(el); targets.push({ el, scene: sc });
      }
    }
    p.elements = els;
    // takes: scenes in order, events spread over the length
    const segLen = L / o.scenes;
    scenes.forEach((sc, i) => { if (i) evs.push(S.newEvent(i * segLen, 'show', sc.id)); if (i) evs.push(S.newEvent(i * segLen, 'hide', scenes[i - 1].id)); });
    targets.forEach((tg, i) => {
      const si = scenes.indexOf(tg.scene), t0 = si * segLen + 1 + rnd() * (segLen - 4);
      evs.push(S.newEvent(t0, 'show', tg.el.id));
      if (rnd() < 0.5) evs.push(S.newEvent(Math.min(t0 + 3 + rnd() * 8, (si + 1) * segLen - 0.5), 'hide', tg.el.id));
      if (tg.el.type === 'media' && tg.el.mediaId) { evs.push(S.newEvent(t0 + 0.2, 'video', tg.el.id, { cmd: 'play', src: rnd() * 6 })); evs.push(S.newEvent(t0 + 0.5, 'xform', tg.el.id, { expand: true }, 0.6)); evs.push(S.newEvent(t0 + 3, 'video', tg.el.id, { cmd: 'freeze' })); }
      if (rnd() < 0.15) evs.push(S.newEvent(t0 + 0.3, 'fx', tg.el.id, { kind: ['glitch', 'highlight', 'vhs'][i % 3], amount: 0.8 }, 1.2));
      if (rnd() < 0.2) evs.push(S.newEvent(t0 + 0.4, 'focus', tg.el.id, {}, 0.6)), evs.push(S.newEvent(t0 + 2.5, 'unfocus', null, {}, 0.5));
    });
    for (let t2 = 2; t2 < L; t2 += 6 + rnd() * 8) evs.push(S.newEvent(t2, 'camera', null, { pose: { x: 700 + rnd() * 500, y: 450 + rnd() * 300, tz: 0, zoom: 0.8 + rnd() * 1.2, rx: rnd() * 35, ry: (rnd() - 0.5) * 20, rz: (rnd() - 0.5) * 8, persp: 1500 }, kf: rnd() < 0.5 }, 1.5));
    for (let t2 = 1; t2 < L; t2 += 4 + rnd() * 6) evs.push(S.newEvent(t2, 'speaker', null, { speaker: spk[Math.floor(rnd() * spk.length)].id }));
    for (let t2 = 5; t2 < L; t2 += 25 + rnd() * 20) evs.push(S.newEvent(t2, 'fx', null, { kind: ['signal', 'dip', 'shake', 'interference'][Math.floor(rnd() * 4)], amount: 0.7 }, 0.6));
    // audio: the recording cut into clips on 3 tracks (one per "voice"), plus music on/off
    const trs = [S.newTrack('narration', 'Narration'), S.newTrack('narration', 'Dialogue A'), S.newTrack('narration', 'Dialogue B')];
    trs[1].role = 'dialogue'; trs[2].role = 'dialogue';
    p.audio.tracks = trs;
    p.audio.clips = lines.map((ln, i) => S.newClip({ trackId: trs[ln.voice].id, mediaId: audioId, name: 'line ' + i, start: ln.at, 'in': ln.at, out: ln.at + ln.dur, speakerId: spk[ln.voice % spk.length].id, fadeIn: 0.02, fadeOut: 0.04 }));
    p.takes = [S.newTake('Take 1', evs), S.newTake('Take 2')];
    p.activeTakeId = p.takes[0].id;
    return S.normalize(p);
  }
};
