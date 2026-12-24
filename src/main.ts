import { GIFTS } from './data/gifts';
import { WinterScene } from './three/WinterScene';
import { isFinalGiftUnlocked } from './utils/giftLogic';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const sender = (params.get('from') || 'justthat.twin').slice(0, 28);
const opened = new Set<number>();
const last = GIFTS.length - 1;
let friend = '';

const verses = [
  `Warm wishes from ${sender} to you and yours.`,
  '“For unto you is born this day in the city of David a Saviour, which is Christ the Lord.” Luke 2:11',
  'May your Christmas be merry and your heart be light.',
  'Wishing you safe journeys, full tables and good company.',
  'Thank you for being part of this year.',
  'May 2027 be your brightest year yet.',
];
let v = 0;
const sub = $('sub');
sub.textContent = verses[0];
setInterval(() => { v = (v + 1) % verses.length; sub.textContent = verses[v]; }, 6500);

let scene: WinterScene | null = null;
try {
  scene = new WinterScene($('scene'), GIFTS, opened, true, {
    onSelectGift: (i) => open(i),
    onFirstInteract: () => {},
    onWebGLError: () => {},
  });
} catch {
  // No WebGL: the wishes still open from the button.
}

function refresh() {
  $('count').textContent = `${opened.size} of ${GIFTS.length} wishes opened`;
  $('next').textContent = opened.size === 0 ? 'Open a gift'
    : opened.size === GIFTS.length ? 'Start again'
    : opened.size === last ? 'Open the golden gift' : 'Open the next gift';
}
const nextIndex = () => GIFTS.findIndex((_, i) => !opened.has(i));

let timer = 0;
function open(i: number) {
  clearTimeout(timer);
  const locked = i === last && !isFinalGiftUnlocked(opened, GIFTS.length);
  if (!locked) opened.add(i);
  scene?.focusAndOpenGift(i, !locked);
  scene?.setModalOpen(true);
  if (!locked) scene?.setGift9Unlocked(isFinalGiftUnlocked(opened, GIFTS.length));
  refresh();
  const show = () => {
    $('wt').textContent = locked ? 'Not yet' : GIFTS[i].title;
    $('wm').textContent = locked ? 'The golden gift opens after you have unwrapped the other eight.' : GIFTS[i].message.replace(/^\[Name\]/, friend || 'Friend').replace(/\[Name\]/g, friend || 'friend');
    $('wf').textContent = locked ? '' : i === last ? `With love, from ${sender}` : `From ${sender}`;
    $('more').textContent = opened.size === GIFTS.length ? 'Celebrate' : 'Next gift';
    $('modal').hidden = false;
    $('more').focus();
  };
  timer = window.setTimeout(show, locked ? 0 : 900);
}
function close() {
  $('modal').hidden = true;
  scene?.setModalOpen(false);
  scene?.focusPreset('overview');
}

$('next').onclick = () => {
  if (opened.size === GIFTS.length) {
    opened.clear();
    scene?.resetAllBoxes();
    refresh();
  } else open(nextIndex());
};
$('more').onclick = () => {
  if (opened.size === GIFTS.length) {
    close();
    scene?.setAtmosphereMode('celebration');
  } else {
    $('modal').hidden = true;
    open(nextIndex());
  }
};
$('close').onclick = close;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('modal').hidden) close(); });
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => {
  b.onclick = () => scene?.focusPreset(b.dataset.view as 'overview' | 'castle' | 'penguin');
});

// Song: the official upload, streamed by YouTube. The claude.ai viewer blocks embeds, so there it is a link.
declare const EMBED: boolean;
const SONG = 'cZHaBYb7Q2c';
const canEmbed = EMBED && location.protocol.startsWith('http');
function setMusic(on: boolean) {
  if (!canEmbed) return;
  document.getElementById('player')?.remove();
  if (on) {
    const f = document.createElement('iframe');
    f.id = 'player';
    f.src = `https://www.youtube.com/embed/${SONG}?autoplay=1&loop=1&playlist=${SONG}&playsinline=1`;
    f.allow = 'autoplay; encrypted-media';
    f.title = 'Everybody Loves Christmas';
    document.body.append(f);
  }
  $('music').textContent = `Song: ${on ? 'on' : 'off'}`;
  $('music').setAttribute('aria-pressed', String(on));
}
if (canEmbed) {
  $('music').onclick = () => setMusic(!document.getElementById('player'));
} else {
  const link = document.createElement('a');
  link.id = 'music';
  link.href = `https://www.youtube.com/watch?v=${SONG}`;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'Play our song';
  $('music').replaceWith(link);
}

$<HTMLFormElement>('start').onsubmit = (e) => {
  e.preventDefault();
  const name = $<HTMLInputElement>('name').value.trim();
  friend = name;
  if (name) $('hi').textContent = `Merry Christmas, ${name}`;
  $('cover').hidden = true;
  document.body.classList.remove('veiled');
  scene?.setLocked(false);
  scene?.playUnlockCelebration();
  setMusic(true);
};
const to = params.get('to');
if (to) $<HTMLInputElement>('name').value = to.slice(0, 28);
document.body.classList.add('veiled'); // lifted on "Come in"
refresh();
