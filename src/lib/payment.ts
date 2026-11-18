export function isUsableBankAccount(value: string) {
  return /^\d+$/.test(value.trim()) && /[1-9]/.test(value);
}

export function normalizeBankReference(value: string) {
  return value.trim().toUpperCase().replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
}