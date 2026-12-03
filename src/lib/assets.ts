import {
  Blocks,
  Crown,
  FlaskConical,
  Gem,
  Globe2,
  Orbit,
  ScrollText,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { ExhibitShape } from '@/types/game';

/** 2D glyph used for exhibit thumbnails in cards and the detail sheet. */
export const SHAPE_ICON: Record<ExhibitShape, LucideIcon> = {
  diamond: Gem,
  bust: UserRound,
  vase: FlaskConical,
  crown: Crown,
  totem: Blocks,
  orb: Globe2,
  scroll: ScrollText,
  meteor: Orbit,
};
