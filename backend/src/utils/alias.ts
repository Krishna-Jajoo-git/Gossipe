import crypto from 'crypto';

const ADJECTIVES = [
  'Ghost', 'Midnight', 'Pixel', 'Shadow', 'Nebula', 'Velvet', 'Echo', 'Cipher',
  'Lunar', 'Phantom', 'Aurora', 'Static', 'Prism', 'Cobalt', 'Onyx', 'Crimson',
  'Zenith', 'Mirage', 'Quantum', 'Nova', 'Silent', 'Cosmic', 'Frost', 'Ember',
  'Vortex', 'Spectral', 'Drift', 'Pulse', 'Neon', 'Rogue', 'Astra', 'Solstice',
];

const AVATAR_COLORS = [
  '#8b5cf6', '#6366f1', '#ec4899', '#06b6d4', '#10b981',
  '#f59e0b', '#ef4444', '#3b82f6', '#a855f7', '#14b8a6',
];

export function generateAliasCandidate(): { displayName: string; avatarColor: string } {
  const word = ADJECTIVES[crypto.randomInt(0, ADJECTIVES.length)];
  const num = crypto.randomInt(10, 999);
  const avatarColor = AVATAR_COLORS[crypto.randomInt(0, AVATAR_COLORS.length)];
  return {
    displayName: `${word}_${num}`,
    avatarColor,
  };
}

export function generateAliasOptions(count = 3): Array<{ displayName: string; avatarColor: string }> {
  const seen = new Set<string>();
  const options: Array<{ displayName: string; avatarColor: string }> = [];
  while (options.length < count) {
    const candidate = generateAliasCandidate();
    if (!seen.has(candidate.displayName)) {
      seen.add(candidate.displayName);
      options.push(candidate);
    }
  }
  return options;
}

