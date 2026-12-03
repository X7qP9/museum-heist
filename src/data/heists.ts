import type { HeistTarget } from '@/types/game';

/**
 * Preview content for the Heists tab. Nothing is simulated yet - the cards are
 * explicit "preview" copy until the backend arrives.
 */
export const HEIST_TARGETS: HeistTarget[] = [
  {
    id: 'candy-depot',
    name: 'Candy Depot',
    city: 'Neon District',
    risk: 'low',
    lootPreview: 4200,
    durationMinutes: 8,
    crewSize: 2,
    accent: '#FF7BB0',
  },
  {
    id: 'sock-exchange',
    name: 'Sock Exchange',
    city: 'Old Town',
    risk: 'low',
    lootPreview: 8600,
    durationMinutes: 15,
    crewSize: 3,
    accent: '#B8F75A',
  },
  {
    id: 'clocktower',
    name: 'Brass Clocktower',
    city: 'Museum Mile',
    risk: 'medium',
    lootPreview: 24500,
    durationMinutes: 32,
    crewSize: 4,
    accent: '#FFC85B',
  },
  {
    id: 'ice-gallery',
    name: 'Ice Gallery',
    city: 'Frostline',
    risk: 'medium',
    lootPreview: 41000,
    durationMinutes: 48,
    crewSize: 5,
    accent: '#64E3FF',
  },
  {
    id: 'royal-vault',
    name: 'Royal Vault',
    city: 'Crown Hill',
    risk: 'high',
    lootPreview: 98000,
    durationMinutes: 90,
    crewSize: 6,
    accent: '#B98CFF',
  },
];

export const RISK_LABEL: Record<HeistTarget['risk'], string> = {
  low: 'Low risk',
  medium: 'Medium risk',
  high: 'High risk',
};
