// All money is integer minor units (cents). Never floats.
// Business rule: customer pays listing price + surcharge; seller earns the FULL listing price;
// the surcharge is Lootera's platform fee. Surcharge is in basis points (2000 = 20%).
export interface OrderAmounts { listingCents: number; surchargeCents: number; totalCents: number; sellerEarningsCents: number; platformFeeCents: number; }
export function computeOrderAmounts(listingCents: number, quantity = 1, surchargeBps = 2000): OrderAmounts {
  if (![listingCents, quantity, surchargeBps].every(Number.isSafeInteger) || listingCents <= 0 || quantity <= 0 || surchargeBps < 0 || surchargeBps > 10000)
    throw new RangeError("Invalid pricing input");
  const subtotal = listingCents * quantity;
  const surcharge = Math.round((subtotal * surchargeBps) / 10000);
  return { listingCents: subtotal, surchargeCents: surcharge, totalCents: subtotal + surcharge, sellerEarningsCents: subtotal, platformFeeCents: surcharge };
}
