// Adds silent videos in steps and counts the pictures each one really shows. Nothing leaves the browser.
const STEPS = [1, 2, 4, 6, 9, 12, 16, 20, 25, 30, 36, 42, 49, 56, 64, 72, 81, 90, 100], MOST = STEPS.at(-1);
const RATE = 30, SETTLE = 1000, WATCH = 2500, START_LIMIT = 6000;
const ADDRESS = 'https://kabibabes.github.io/roomwall/video-test/';
const $ = (id) => document.getElementById(id);
let wake = () => {};
const wait = (ms) => new Promise((done) => { wake = done; setTimeout(done, stopped ? 0 : ms); });      // halt() ends it early
const count = (n) => (n === MOST ? `${MOST} or more` : String(n)), videos = (n) => `${count(n)} video${n === 1 ? '' : 's'}`;
let clip, stopped = '', score = 0, running = false;

const dare = /^#(\d{1,3})$/.exec(location.hash)?.[1];
if (dare >= 1 && dare <= MOST) {
  $('dare').textContent = `Someone’s computer played ${videos(+dare)} at once. Can yours beat that?`;
  $('dare').hidden = false;
}

/** The number of columns that gives n wide tiles the most room. */
function fit(n) {
  const { clientWidth: w, clientHeight: h } = $('grid');
  let best = { width: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols), width = Math.floor(Math.min((w - 2 * (cols - 1)) / cols, ((h - 2 * (rows - 1)) / rows) * 16 / 9));
    if (width > best.width) best = { width, cols };
  }
  $('grid').style.gridTemplateColumns = `repeat(${best.cols}, ${best.width}px)`;
  $('grid').style.gridAutoRows = `${Math.floor(best.width * 9 / 16)}px`;
}

function add() {
  const v = document.createElement('video');
  Object.assign(v, { muted: true, loop: true, playsInline: true, disablePictureInPicture: true, src: clip });
  $('grid').append(v);
  return v.play().then(() => true, () => false);
}

const shown = (v) => { const q = v.getVideoPlaybackQuality(); return q.totalVideoFrames - q.droppedVideoFrames; };

/** True when at most one video in twenty lost more than a fifth of its pictures. */
async function smooth() {
  const all = [...$('grid').children], before = all.map(shown), began = performance.now();
  await wait(WATCH);
  const due = (performance.now() - began) / 1000 * RATE * 0.8;
  return all.filter((v, i) => shown(v) - before[i] < due).length <= all.length / 20;
}

async function run() {
  if (running) return;
  running = true; stopped = ''; score = 0;
  $('now').textContent = 'Loading the video…';
  $('stage').showModal();
  try {
    if (!clip) {
      const answer = await fetch('clip.mp4');
      if (!answer.ok) throw new Error(`clip.mp4 answered ${answer.status}`);
      clip = URL.createObjectURL(await answer.blob());
    }
    for (const n of STEPS) {
      if (stopped) break;
      $('now').textContent = `${n} video${n === 1 ? '' : 's'} playing`;
      fit(n);
      const starts = [];
      while ($('grid').children.length < n) starts.push(add());
      const started = await Promise.race([Promise.all(starts), wait(START_LIMIT).then(() => [false])]);
      if (stopped || started.includes(false)) break;
      await wait(SETTLE);
      if (!(await smooth()) && !stopped && !(await smooth())) break;
      if (!stopped) score = n;
    }
  } catch (error) {
    console.error(error);
    stopped = 'load';
  }
  for (const v of [...$('grid').children]) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }
  running = false;
  if ($('stage').open) $('stage').close();
  report();
}

function report() {
  const late = { hidden: 'The test stopped because this tab was hidden. ', user: 'You stopped the test early. ' }[stopped] || '';
  $('score').textContent = score ? `Your computer played ${videos(score)} at once` : stopped && stopped !== 'load' ? 'No result yet' : 'The test video did not play';
  $('meaning').textContent = score
    ? `${late}For live videos of 2 Mbit/s each, ${score} at once also need${score === 1 ? 's' : ''} about ${score * 2} Mbit/s of internet.`
    : late || 'Reload the page and try again, or use another browser.';
  $('share').hidden = !score; $('said').textContent = ''; $('link').hidden = true;
  $('intro').hidden = true; $('result').hidden = false;
  $('result').focus();
}

async function share() {
  const url = `${ADDRESS}#${score}`, text = `My computer plays ${videos(score)} at once. Can yours beat that?`;
  if (navigator.share) {
    try { await navigator.share({ title: document.title, text, url }); return; } catch (error) { if (error.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    $('said').textContent = 'Copied. Paste it anywhere.';
  } catch {
    $('link').value = url; $('link').hidden = false; $('link').select();
    $('said').textContent = 'Copy this link:';
  }
}

const halt = (why) => { if (running && !stopped) { stopped = why; wake(); } };
$('start').onclick = $('again').onclick = run;
$('share').onclick = share;
$('stop').onclick = () => { halt('user'); $('stage').close(); };
$('stage').addEventListener('cancel', () => halt('user'));
document.addEventListener('visibilitychange', () => { if (document.hidden) halt('hidden'); });
addEventListener('resize', () => { if (running && $('grid').children.length) fit($('grid').children.length); });
