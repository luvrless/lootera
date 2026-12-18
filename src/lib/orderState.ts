// Order lifecycle state machine. Illegal transitions throw; every transition must be audited by the caller.
export type OrderStatus = "pending_payment"|"paid"|"delivered"|"completed"|"disputed"|"refunded"|"cancelled";
const T: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ["paid","cancelled"],
  paid: ["delivered","refunded","disputed","cancelled"],
  delivered: ["completed","disputed"],
  disputed: ["completed","refunded"],
  completed: [], refunded: [], cancelled: [],
};
export const canTransition = (a: OrderStatus, b: OrderStatus) => T[a].includes(b);
export function assertTransition(a: OrderStatus, b: OrderStatus) {
  if (!canTransition(a, b)) throw new Error(`Illegal order transition ${a} -> ${b}`);
}
