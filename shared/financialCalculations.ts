/**
 * Shared Financial & Currency Calculation Engine for JAGA 2.0 B2B Operations
 * Strictly uses integer cents (sen) arithmetic to guarantee zero floating-point rounding errors.
 */

export interface FinancialLineItem {
  description: string;
  quantity: number;
  amount: number; // in RM (e.g. 5.00)
  unitPrice?: number; // in RM (e.g. 5.00)
}

export interface FinancialCalculationResult {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  centsSubtotal: number;
  centsTotal: number;
  formattedSubtotal: string;
  formattedTotal: string;
}

/**
 * Converts a monetary RM string or number to integer cents (sen).
 * e.g. "3.99" -> 399, 5 -> 500, "123.45" -> 12345
 */
export function rmToCents(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return 0;
    return Math.round(value * 100);
  }
  const str = String(value).trim().replace(/,/g, '');
  if (!str) return 0;
  if (!/^(0|[1-9]\d{0,9})(\.\d{1,4})?$/.test(str)) {
    throw new Error(`Invalid monetary amount: "${str}". Use non-negative RM format (e.g. 3.99).`);
  }
  const [whole, fraction = ''] = str.split('.');
  const twoDecimals = fraction.padEnd(2, '0').slice(0, 2);
  return Number(whole) * 100 + Number(twoDecimals);
}

/**
 * Converts integer cents (sen) back to a numeric RM amount.
 * e.g. 399 -> 3.99
 */
export function centsToRm(cents: number): number {
  if (!Number.isSafeInteger(cents) || cents < 0) return 0;
  return Math.round(cents) / 100;
}

/**
 * Formats a numeric RM amount or cents to standard Malaysian Ringgit string ("RM 3.99").
 */
export function formatMYR(amount: number | string, includePrefix = true): string {
  const cents = typeof amount === 'number' ? rmToCents(amount) : rmToCents(amount);
  const rm = (cents / 100).toFixed(2);
  const parts = rm.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const formatted = parts.join('.');
  return includePrefix ? `RM ${formatted}` : formatted;
}

/**
 * Calculates a single line item amount in integer cents and returns the RM amount.
 */
export function calculateLineItem(quantity: number, unitPrice: number | string): { cents: number; amount: number; formatted: string } {
  const safeQty = Number.isSafeInteger(quantity) && quantity >= 0 ? quantity : 0;
  const unitCents = rmToCents(unitPrice);
  const lineCents = safeQty * unitCents;
  const amount = centsToRm(lineCents);
  return {
    cents: lineCents,
    amount,
    formatted: formatMYR(amount)
  };
}

/**
 * Computes subtotal, optional discount, optional tax, and grand total across line items.
 * Strictly guarantees integer cents precision throughout.
 */
export function computeFinancialSummary(
  items: Array<{ quantity: number; amount: number }>,
  options?: {
    discountCents?: number;
    discountRm?: number | string;
    taxPercent?: number; // e.g. 0 for no tax, 6 for 6% SST
  }
): FinancialCalculationResult {
  let centsSubtotal = 0;
  for (const item of items) {
    centsSubtotal += rmToCents(item.amount);
  }

  // Calculate discount in cents
  let centsDiscount = 0;
  if (options?.discountCents !== undefined) {
    centsDiscount = Math.min(centsSubtotal, Math.max(0, Math.round(options.discountCents)));
  } else if (options?.discountRm !== undefined) {
    centsDiscount = Math.min(centsSubtotal, rmToCents(options.discountRm));
  }

  const centsAfterDiscount = Math.max(0, centsSubtotal - centsDiscount);

  // Calculate tax in cents if explicitly configured
  let centsTax = 0;
  if (options?.taxPercent && options.taxPercent > 0) {
    centsTax = Math.round((centsAfterDiscount * options.taxPercent) / 100);
  }

  const centsTotal = centsAfterDiscount + centsTax;

  const subtotal = centsToRm(centsSubtotal);
  const discountAmount = centsToRm(centsDiscount);
  const taxAmount = centsToRm(centsTax);
  const total = centsToRm(centsTotal);

  return {
    subtotal,
    discountAmount,
    taxAmount,
    total,
    centsSubtotal,
    centsTotal,
    formattedSubtotal: formatMYR(subtotal),
    formattedTotal: formatMYR(total)
  };
}

/**
 * Standard B2B Quotation Formula:
 * - One-off sticker charge: eligible uninvoiced stickers * sticker_unit_price
 * - Initial monthly service estimate: enrolled active workers * monthly_worker_rate
 */
export function calculateB2BQuotation(params: {
  workerCount: number;
  stickerCount: number;
  workerRate: number | string;
  stickerUnitPrice: number | string;
}): {
  stickerCost: number;
  monthlyServiceCost: number;
  totalAmount: number;
  centsStickerCost: number;
  centsMonthlyCost: number;
  centsTotal: number;
  formattedStickerCost: string;
  formattedMonthlyCost: string;
  formattedTotal: string;
} {
  const stickers = calculateLineItem(params.stickerCount, params.stickerUnitPrice);
  const workers = calculateLineItem(params.workerCount, params.workerRate);
  const centsTotal = stickers.cents + workers.cents;
  const totalAmount = centsToRm(centsTotal);

  return {
    stickerCost: stickers.amount,
    monthlyServiceCost: workers.amount,
    totalAmount,
    centsStickerCost: stickers.cents,
    centsMonthlyCost: workers.cents,
    centsTotal,
    formattedStickerCost: stickers.formatted,
    formattedMonthlyCost: workers.formatted,
    formattedTotal: formatMYR(totalAmount)
  };
}
