export const isPlatformRole = (role: string) => role === 'platform_admin' || role === 'platform_owner';

export function protectOrderPhone<T extends { customer_phone?: string | null }>(order: T, role: string) {
  return { ...order, customer_phone: isPlatformRole(role) ? order.customer_phone ?? null : null };
}