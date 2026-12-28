// Pictures for the sample posts, drawn from a few shapes: small files, and nobody's copyright.
const PALETTES = {
  Gardens: ['#dfe8cf', '#7da453', '#2f5d3a', '#f2b84b', '#e4572e'],
  Coffee: ['#efe2d0', '#b9794a', '#4a2c1d', '#e8c39e', '#d9552b'],
  Walks: ['#d8e6ee', '#6f9fb8', '#25475c', '#f4d58d', '#e07a5f'],
  Cities: ['#e7dff0', '#8d79b8', '#33285c', '#f6bd60', '#ee6c4d'],
  Recipes: ['#fbe7d3', '#ec9a5c', '#8c2f39', '#f7d488', '#5a8a5e'],
  Reading: ['#e9e6df', '#a8a293', '#2b2d42', '#ef9b6d', '#4f7cac'],
};

/** The same numbers for the same seed, so that a build changes nothing. */
const randomFrom = (seed) => {
  let state = seed * 7919 + 17;
  return (low, high) => {
    state = (state * 48271) % 2147483647;
    return low + (state / 2147483647) * (high - low);
  };
};
const svg = (width, height, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`;
const n = (value) => value.toFixed(0);

/** A landscape: a sky, a sun, and three hills or rows of buildings. */
export function picture(tag, seed) {
  const [sky, middle, dark, light, accent] = PALETTES[tag];
  const random = randomFrom(seed + 1);
  const shapes = [`<rect width="640" height="360" fill="${sky}"/>`, `<circle cx="${n(random(90, 550))}" cy="${n(random(70, 150))}" r="${n(random(34, 66))}" fill="${seed % 3 ? light : accent}"/>`];
  for (const [level, colour] of [[190, light], [235, middle], [285, dark]]) {
    if (tag === 'Cities') {
      for (let x = -10; x < 640;) {
        const width = random(38, 92);
        const top = level - random(0, 90);
        shapes.push(`<rect x="${n(x)}" y="${n(top)}" width="${n(width)}" height="360" fill="${colour}"/>`);
        x += width + random(0, 14);
      }
    } else {
      const [a, b, c] = [random(-60, 40), random(-70, 50), random(-50, 50)];
      shapes.push(`<path d="M0 ${n(level + a)}C160 ${n(level + b)} 240 ${n(level - b)} 360 ${n(level + c)}S560 ${n(level - a)} 640 ${n(level + b)}V360H0Z" fill="${colour}"/>`);
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const [x, y, r] = [random(30, 610), random(250, 335), random(7, 17)];
    shapes.push(tag === 'Gardens' || tag === 'Recipes'
      ? `<path d="M${n(x)} ${n(y + 60)}V${n(y)}" stroke="${middle}" stroke-width="4"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${i % 2 ? accent : light}"/>`
      : `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r / 2.5)}" fill="${i % 2 ? accent : light}"/>`);
  }
  return svg(640, 360, shapes.join(''));
}

/** A face with hair and shoulders. */
export function avatar(seed) {
  const [background, clothes, hair] = [['#f4d58d', '#33285c', '#4a2c1d'], ['#bcd8c1', '#8c2f39', '#d9a066'], ['#f3c1b0', '#25475c', '#201a17']][seed % 3];
  return svg(96, 96, `<rect width="96" height="96" fill="${background}"/><circle cx="48" cy="40" r="25" fill="${hair}"/><circle cx="48" cy="45" r="18" fill="#f0c8a4"/><path d="M12 96c4-24 18-32 36-32s32 8 36 32Z" fill="${clothes}"/>`);
}
