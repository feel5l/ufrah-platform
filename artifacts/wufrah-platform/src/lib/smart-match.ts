import { evaluateCascade } from './cascade-engine.ts';
import { calculateEconomics } from './economics.ts';
import { EMPTY_COSTS, type MatchCandidate } from './competition-types.ts';
import type { Listing } from './demo-types';
export function rankMatches(listing: Listing, candidates: MatchCandidate[], now: Date) {
  const decision = evaluateCascade(listing, now);
  return candidates.map(candidate => {
    const reasons: string[] = [];
    const numeric = [candidate.quantity, candidate.capacity, candidate.transportHours, candidate.totalCost, candidate.offeredPrice];
    if (numeric.some(v => !Number.isFinite(v) || v < 0) || candidate.quantity <= 0 || candidate.offeredPrice > 1e9 || candidate.totalCost > 1e9 || candidate.quantity > 200 || candidate.transportHours > 720) reasons.push('مدخلات رقمية غير صالحة');
    if (!candidate.id.trim() || !candidate.name.trim() || !candidate.reference.trim() || !['manual', 'scenario'].includes(candidate.source)) reasons.push('يلزم اسم ومصدر يدوي أو سيناريو معلن');
    if (candidate.distanceKm !== null && (!Number.isFinite(candidate.distanceKm) || candidate.distanceKm < 0)) reasons.push('المسافة المدخلة غير صالحة');
    if (!candidate.eligible) reasons.push('لم تُقر أهلية الجهة');
    if (!candidate.storageSuitable) reasons.push('لم تُقر ملاءمة ظروف النقل');
    if (candidate.quantity > listing.quantity || candidate.quantity > candidate.capacity) reasons.push('الكمية تتجاوز المخزون أو السعة');
    if (decision.status !== 'eligible') reasons.push(...decision.reasons);
    if (decision.remainingHours !== null && candidate.transportHours >= decision.remainingHours) reasons.push('وقت الوصول خارج نافذة المسار الحالي');
    let net: number | null = null;
    if (!reasons.length) net = calculateEconomics(candidate.quantity, candidate.offeredPrice,
      { ...EMPTY_COSTS, transport: candidate.totalCost, sorting: 0, packaging: 0, cooling: 0, storage: 0, fees: 0, other: 0 },
      decision.route !== 'خيري' && decision.route !== 'تحويل حيوي').net;
    return { ...candidate, eligibleForMatch: !reasons.length, net, reasons: reasons.length ? reasons : ['استوفى قيود البيانات والسعة والوقت المعلنة؛ الترتيب بصافي العائد ثم زمن النقل ثم المسافة إن عُرفت.'] };
  }).sort((a, b) => Number(b.eligibleForMatch) - Number(a.eligibleForMatch) || (b.net ?? -Infinity) - (a.net ?? -Infinity) || a.transportHours - b.transportHours || (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
}
