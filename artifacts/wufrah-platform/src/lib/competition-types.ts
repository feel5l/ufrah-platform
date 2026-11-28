import type { Destination } from './demo-types';
export type Maturity = 'unknown' | 'crop-appropriate' | 'khalal' | 'rutab' | 'tamr';
export type DataSource = 'measured' | 'declared' | 'assumed' | 'unknown';
export interface PassportData {
  maturity: Maturity;
  temperatureC: number | null;
  temperatureSource: DataSource;
  storageEvidence: string;
  storageChanged?: boolean;
  transportHours: number | null;
  recipientEligible: boolean;
  recipientEvidence: string;
  bioFacilityAccepted: boolean;
  source: string;
  evidence: string;
  mode: 'simulation' | 'field';
  checkedAt: string;
}
export interface Decision {
  status: 'eligible' | 'review' | 'quarantine';
  route: Destination | null;
  reasons: string[];
  warnings: string[];
  missing: string[];
  reference: string;
  remainingHours: number | null;
  completeness: string;
}
export interface CostInput {
  transport: number | null;
  sorting: number | null;
  packaging: number | null;
  cooling: number | null;
  storage: number | null;
  fees: number | null;
  other: number | null;
  source: 'entered' | 'reference' | 'field';
  reference: string;
}
export const COST_KEYS = ['transport', 'sorting', 'packaging', 'cooling', 'storage', 'fees', 'other'] as const;
export const EMPTY_COSTS: CostInput = { transport: null, sorting: null, packaging: null, cooling: null, storage: null, fees: null, other: null, source: 'entered', reference: '' };
export interface AuditEvent { id: string; at: string; action: string; entityId: string; result: string; }
export interface OrderReview { reason: string; at: string; }
export interface MatchCandidate {
  id: string; name: string; quantity: number; capacity: number; transportHours: number;
  distanceKm: number | null; totalCost: number; offeredPrice: number;
  eligible: boolean; storageSuitable: boolean; source: 'manual' | 'scenario'; reference: string;
}
