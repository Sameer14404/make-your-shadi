/**
 * Formats integer paise as Indian Rupees with Indian digit grouping
 * (last three digits, then groups of two). Paise are shown only when non-zero.
 * Uses integer arithmetic only. Money is never handled as floating-point rupees.
 *
 *   formatInrFromPaise(123450)    → "₹1,234.50"
 *   formatInrFromPaise(124500000) → "₹12,45,000"
 */
export function formatInrFromPaise(paise: number | bigint): string {
  let value: bigint;
  if (typeof paise === "bigint") {
    value = paise;
  } else {
    if (!Number.isSafeInteger(paise)) {
      throw new RangeError("Amount must be a safe integer number of paise");
    }
    value = BigInt(paise);
  }

  const negative = value < BigInt(0);
  const absolute = negative ? -value : value;
  const rupees = (absolute / BigInt(100)).toString();
  const remainder = Number(absolute % BigInt(100));

  return `${negative ? "-" : ""}₹${groupIndian(rupees)}${
    remainder === 0 ? "" : `.${remainder.toString().padStart(2, "0")}`
  }`;
}

function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  return `${rest.replace(/\B(?=(\d{2})+$)/g, ",")},${lastThree}`;
}
