const CART_QUANTITY_LIMIT = 20;

export function canAddCartQuantity(
  currentQuantity: number,
  quantityToAdd: number,
  availableStock: number
): boolean {
  return Number.isInteger(currentQuantity) &&
    Number.isInteger(quantityToAdd) &&
    Number.isInteger(availableStock) &&
    quantityToAdd > 0 &&
    availableStock > 0 &&
    currentQuantity + quantityToAdd <= Math.min(availableStock, CART_QUANTITY_LIMIT);
}

export function clampCartQuantity(quantity: number, availableStock: number): number {
  return Math.min(Math.floor(quantity), Math.max(0, availableStock), CART_QUANTITY_LIMIT);
}
