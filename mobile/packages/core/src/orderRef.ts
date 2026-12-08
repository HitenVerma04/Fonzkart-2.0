// The order ID staff see: #NRWM + device letter + state + that device's running number in that state (#NRWMMKA1 is
// the first mobile picked up in Karnataka). The backend gives it once (OrderRefs, OrderRefService) and keeps it in the
// order's answers as "orderRef"; some lists send it ready as `orderRef`. Older orders without one show their number.
// Customers never see it.

type WithRef = { orderNumber?: number | null; orderRef?: string | null; answers?: unknown };

export function orderRef(o: WithRef): string {
  if (o.orderRef) return o.orderRef.startsWith('#') ? o.orderRef : `#${o.orderRef}`;
  let answers = o.answers;
  if (typeof answers === 'string') {
    try {
      answers = JSON.parse(answers);
    } catch {
      answers = null;
    }
  }
  const stored = answers && typeof answers === 'object' ? (answers as Record<string, unknown>).orderRef : undefined;
  if (typeof stored === 'string' && stored) return `#${stored}`;
  return o.orderNumber != null ? `#${o.orderNumber}` : '#—';
}
