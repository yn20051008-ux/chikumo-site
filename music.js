// こっこちゃんのおさんぽ。付点四分音符 = 76、6/8拍子、40小節で約63秒。
// 1はド、2はレ。ドの下のシ・ラ・ソは b a g。空白は余韻。
const phrases = [
  ['3 5 32','2  b 2','1 3 21','b  g  ','a 1 43','3  1 g','a 2 1a','b  2  '],
  ['3 5 65','2  5 2','3 1 a1','b  g  ','1 4 65','3  1 3','4 2 a1','2     '],
  ['5 3  5','7 5 42','6 5 31','5  3  ','4 6 54','3 5 32','2 4 21','b  2  '],
  ['3  1 g','2  b g','1  3 5','3     ','4  1 a','3  1 g','a 1 24','2  b  '],
  ['3 5 32','2  b 2','1 3 56','5  3  ','4 6 54','3  1 g','a 2 b2','1     ']
];
const notes = { g:67, a:69, b:71, 1:72, 2:74, 3:76, 4:77, 5:79, 6:81, 7:83 };
const chords = [[48,55,64,67],[47,55,62,67],[45,52,60,64],[40,52,59,67],
                [41,53,60,69],[40,55,60,67],[38,53,57,62],[43,55,59,62]];
const eighth = 60 / 76 / 3;

// 基音に重ねる倍音の比率、強さ、立ち上がりと余韻。
const piano = [2, .19, .012, 1.6], box = [3.01, .10, .007, 1.45];
const wood = [3.95, .065, .006, .58], pluck = [2, .24, .009, .42];
const strings = [2.005, .14, .32, 2.45];
// 入口・島・部屋・ベガス・モール・カフェ・空港の主旋律と伴奏。
const duets = [[box,piano],[wood,pluck],[piano,strings],[box,pluck],
               [pluck,wood],[piano,wood],[box,strings]];

export function score(ctx, output) {
  const echo = ctx.createDelay();
  echo.delayTime.value = eighth * 1.5;
  const wet = ctx.createGain();
  wet.gain.value = .105;
  echo.connect(wet).connect(output);

  function play(key, time, volume, [ratio, overtone, attack, decay]) {
    const hz = 440 * 2 ** ((key - 69) / 12);
    for (const [multiple, level, length] of [[1,1,decay],[ratio,overtone,decay * .58]]) {
      const osc = ctx.createOscillator(), env = ctx.createGain();
      osc.frequency.value = hz * multiple;
      env.gain.setValueAtTime(0, time);
      env.gain.linearRampToValueAtTime(volume * level, time + attack);
      env.gain.exponentialRampToValueAtTime(volume * level * .004, time + length * .9);
      env.gain.linearRampToValueAtTime(0, time + length);
      osc.connect(env);
      env.connect(output);
      env.connect(echo);
      osc.start(time);
      osc.stop(time + length);
    }
  }

  return (step, time, place) => {
    const bar = Math.floor(step / 6) % 40, beat = step % 6;
    const [lead, backing] = duets[place] || duets[0];
    const chord = bar === 39 ? chords[0] : chords[bar % 8];
    const note = phrases[Math.floor(bar / 8)][bar % 8][beat];
    if (note !== ' ') play(notes[note], time, beat % 3 ? .073 : .10, lead);
    if (!beat) play(chord[0], time, .075, piano);
    if (backing === strings) {
      if (!beat) for (const key of chord.slice(1)) play(key, time, .031, strings);
    } else if (beat === 1 || beat === 3 || beat === 5) {
      play(chord[beat === 1 ? 1 : beat === 3 ? 3 : 2], time, .048, backing);
    }
  };
}

const button = document.querySelector('.music');
if (button && window.AudioContext) {
  button.hidden = false;
  let ctx, master, tick, timer, pause, next, step = 0, enabled = false;
  function schedule() {
    if (next < ctx.currentTime) next = ctx.currentTime + .01;
    while (next < ctx.currentTime + .2) {
      tick(step++, next, window.chikumo3d?.place?.index ?? 0);
      next += eighth;
    }
  }
  function sync() {
    clearInterval(timer);
    if (!ctx) return;
    clearTimeout(pause);
    master.gain.cancelScheduledValues(ctx.currentTime);
    if (!enabled || document.hidden) {
      master.gain.setTargetAtTime(0, ctx.currentTime, .008);
      if (document.hidden) ctx.suspend();
      else pause = setTimeout(() => ctx.suspend(), 55);
      return;
    }
    master.gain.setTargetAtTime(1.15, ctx.currentTime, .012);
    ctx.resume().catch(() => {
      enabled = false;
      button.setAttribute('aria-pressed', 'false');
      clearInterval(timer);
    });
    schedule();
    timer = setInterval(schedule, 60);
  }
  button.addEventListener('click', () => {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      tick = score(ctx, master);
      next = ctx.currentTime + .02;
    }
    enabled = !enabled;
    button.setAttribute('aria-pressed', String(enabled));
    sync();
  });
  document.addEventListener('visibilitychange', sync);
}
