/* Stands in for the server in the demo. Every room is invented, and every answer is made here in the browser. */
(() => {
  const FIRST = ['velvet', 'quartz', 'ruby', 'neon', 'cherry', 'midnight', 'golden', 'scarlet', 'pixel', 'indigo', 'satin', 'coral', 'misty', 'jade', 'silver'];
  const LAST = ['ember', 'marlowe', 'static', 'juniper', 'atlas', 'tempo', 'arcade', 'encore'];
  const TAGS = ['chat', 'music', 'dance', 'cosplay', 'gaming', 'guitar', 'art', 'karaoke', 'vinyl', 'piano', 'cooking', 'latenight', 'neon', 'yoga', 'poetry', 'garden'];
  const SUBJECTS = ['Late night chat and vinyl', 'Painting on stream, come and say hi', 'Karaoke until midnight', 'Game night with friends', 'Cocktail hour', 'Acoustic requests', 'New costume tonight', 'Cooking something spicy'];
  const PLACES = [['ER', 'Lisbon'], ['NA', 'Montreal'], ['ER', 'Prague'], ['SA', 'Medellin'], ['AS', 'Osaka'], ['O', 'Auckland']];
  const PAGE = 30, now = Date.now() / 1000;
  const rooms = Array.from({ length: FIRST.length * LAST.length }, (_, i) => {
    const name = `${FIRST[i % FIRST.length]}_${LAST[(i % FIRST.length + Math.floor(i / FIRST.length)) % LAST.length]}`, [region, location] = PLACES[i % 6];
    return {
      name, region, location, gender: i % 5 === 3 ? 'c' : 'f', isNew: i % 7 === 3, subject: SUBJECTS[(i * 3) % 8],
      viewers: Math.round(9800 / (i + 1.2)), followers: 182000 - i * 1400, started: Math.floor(now - 600 - (i * 1777) % 16000),
      tags: [...new Set([TAGS[i % 5], TAGS[(i * 3 + 1) % 9], TAGS[(i * 5 + 2) % 16], TAGS[(i * 7 + 6) % 16]])],
      img: `data:image/svg+xml,${encodeURIComponent(roomArt(name).svg)}#`,
    };
  });
  const AWAY = rooms[13].name;      // one favourite is offline, to show how that looks

  function list(p) {
    const q = p.get('q').toLowerCase(), tags = p.get('tag').split(',').filter(Boolean), genders = p.get('genders').split(',').filter(Boolean), from = Number(p.get('offset'));
    const hits = rooms.filter((r) => r.name !== AWAY && (!genders.length || genders.includes(r.gender)) && (!p.get('region') || r.region === p.get('region'))
      && tags.every((t) => r.tags.includes(t)) && (p.get('new') !== 'true' || r.isNew) && r.viewers >= Number(p.get('least'))
      && `${r.name} ${r.subject} ${r.tags.join(' ')}`.toLowerCase().includes(q));
    return { rooms: hits.slice(from, from + PAGE), total: hits.length, next: from + PAGE < hits.length ? from + PAGE : null, matched: true, locked: 0 };
  }
  function tagCounts() {
    const count = new Map();
    for (const r of rooms) for (const t of r.tags) count.set(t, (count.get(t) || 0) + 1);
    return { tags: [...count].sort((a, b) => b[1] - a[1]) };
  }
  const status = (p) => Object.fromEntries(p.get('names').split(',').map((name) => {
    const r = rooms.find((x) => x.name === name);
    if (!r) return [name, { status: 'missing', viewers: 0, subject: '' }];
    return [name, name === AWAY ? { status: 'offline', viewers: 0, subject: '' } : { status: 'public', viewers: Math.round(r.viewers * (0.97 + Math.random() * 0.06)), subject: r.subject }];
  }));
  const answers = { '/api/rooms': list, '/api/tags': tagCounts, '/api/status': status };
  const real = window.fetch;
  window.fetch = async (path, options) => {
    const url = new URL(path, location.origin), answer = answers[url.pathname];
    if (!answer) return real(path, options);
    await new Promise((done) => setTimeout(done, 120));
    options?.signal?.throwIfAborted();
    return Response.json(answer(url.searchParams));
  };

  // A first visit starts with something on the wall, and without the tip about Chaturbate's own speaker button.
  if (!localStorage.roomwall) localStorage.roomwall = JSON.stringify({ tipped: true, wall: [0, 1, 2, 4, 5].map((i) => rooms[i]), faves: [1, 4, 7, 13].map((i) => rooms[i]) });
})();
