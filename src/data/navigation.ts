import { Crosshair, Landmark, ShieldHalf, Sparkles, Trophy, type LucideIcon } from 'lucide-react';
import type { ScreenId } from '@/types/game';

export interface NavItem {
  id: ScreenId;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'museum', label: 'Museum', icon: Landmark },
  { id: 'heists', label: 'Heists', icon: Crosshair },
  { id: 'collection', label: 'Collection', icon: Sparkles },
  { id: 'defense', label: 'Defense', icon: ShieldHalf },
  { id: 'leaderboard', label: 'Ranks', icon: Trophy },
];
