// A picture for an invented room: two colours and two lights, always the same for the same name.
function roomArt(name) {
  let n = 7;
  for (const c of name) n = (n * 31 + c.charCodeAt(0)) % 100003;
  const hue = n % 360, x = 34 + n % 60, y = 38 + n % 25;
  return {
    hue, x, y,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="a" cx=".3" cy=".25"><stop stop-color="hsl(${hue} 80% 60%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360} 65% 20%)"/></radialGradient></defs><rect width="160" height="90" fill="url(#a)"/><circle cx="${x + 20}" cy="${y + 8}" r="26" fill="hsl(${(hue + 30) % 360} 90% 75%)" fill-opacity=".35"/><circle cx="${x + 52}" cy="${y - 8}" r="14" fill="hsl(${(hue + 300) % 360} 90% 75%)" fill-opacity=".4"/></svg>`,
  };
}
