// Order lifecycle state machine. Illegal transitions throw; every transition is written to order_events.
export type OrderStatus = "pending_payment"|"paid"|"delivered"|"completed"|"disputed"|"refunded"|"cancelled";
const T: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ["paid","cancelled","disputed"], // disputed: only orders paid directly to the seller
  paid: ["delivered","refunded","disputed","cancelled"],
  delivered: ["completed","disputed"],
  disputed: ["completed","refunded","cancelled"],
  completed: [], refunded: [], cancelled: [],
};
export const canTransition = (a: OrderStatus, b: OrderStatus) => T[a].includes(b);
export function assertTransition(a: OrderStatus, b: OrderStatus) {
  if (!canTransition(a, b)) throw new Error(`Illegal order transition ${a} -> ${b}`);
}
