import { statusClass } from './status'
import type { DeliveryStatus, OrderStatus, PaymentStatus } from '~/types/api'

export const EMIRATES = ['sharjah', 'dubai', 'ajman', 'umm_al_quwain', 'ras_al_khaimah', 'fujairah', 'abu_dhabi'] as const

export function orderStatusClass(status: OrderStatus): string {
  return statusClass(status)
}

export function paymentStatusClass(status: PaymentStatus): string {
  return statusClass(status)
}

export function deliveryStatusClass(status: DeliveryStatus): string {
  return statusClass(status)
}

/** The order's main path, used to draw the progress steps. */
export function orderSteps(method: 'delivery' | 'pickup'): OrderStatus[] {
  return method === 'pickup'
    ? ['pending_confirmation', 'confirmed', 'ready_for_pickup', 'delivered', 'completed']
    : ['pending_confirmation', 'confirmed', 'dispatched', 'out_for_delivery', 'delivered', 'completed']
}
