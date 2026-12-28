// Colours of the coat. wall: a wall of its own; without it the wall is a pale tint of the colour
export const COLORS = [
  { name: 'Tomato', color: '#ec2a17', wall: '#f8f5f1' },
  { name: 'Apricot', color: '#f58a3c' },
  { name: 'Sun', color: '#f3b51f' },
  { name: 'Grass', color: '#1fae74', wall: '#f8f5f1' },
  { name: 'Sea', color: '#1f93a8' },
  { name: 'Cobalt', color: '#2a3fe6' },
  { name: 'Violet', color: '#5f59f2' },
  { name: 'Raspberry', color: '#d92c6f' },
  { name: 'Cream', color: '#efe3cf' },
  { name: 'Graphite', color: '#3a3c46' },
  { name: 'Sky', color: '#8fc4f2' },
  { name: 'Cocoa', color: '#7b4a33' },
];

const PAPER = [238, 234, 229],
  TINT = 0.115;
export function wallFor(color) {
  const own = COLORS.find((c) => c.color === color)?.wall;
  if (own) return own;
  const part = (i) => {
    const v = parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(PAPER[i] * (1 - TINT) + v * TINT + 6)
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + part(0) + part(1) + part(2);
}
