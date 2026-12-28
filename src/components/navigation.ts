import type React from 'react';
import {
  Activity,
  Code2,
  Lock,
  Network,
  Play,
  Search,
  ShieldAlert,
  Wrench,
} from 'lucide-react';

export type Tab =
  | 'overview'
  | 'inspect'
  | 'threats'
  | 'network'
  | 'gateway'
  | 'repair'
  | 'simulation'
  | 'badge_sdk';

export const NAV_ITEMS: Array<{
  id: Tab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'inspect', label: 'Inspect Agent', icon: Search },
  { id: 'threats', label: 'Threat Findings', icon: ShieldAlert },
  { id: 'network', label: 'Agent Network', icon: Network },
  { id: 'gateway', label: 'Trust Gateway', icon: Lock },
  { id: 'repair', label: 'Manifest Studio', icon: Wrench },
  { id: 'simulation', label: 'Simulation Lab', icon: Play },
  { id: 'badge_sdk', label: 'Badge & SDK', icon: Code2 },
];
