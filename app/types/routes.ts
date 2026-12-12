/** Delivery routes (roadmap B11). */
export type RouteStop = {
  seq: number
  kind: 'pickup' | 'dropoff'
  delivery_id: string
  order_number: string
  status: string
  name: string
  contact: { name?: string; phone?: string }
  address: string
  located: boolean
  approximate: boolean
  minutes_from_start: number | null
  leg_km: number | null
}
export type RoutePlan = {
  provider: string | null
  estimated: boolean
  start: { label: string } | null
  stops: RouteStop[]
  total_minutes: number
  total_km: number
  navigation_url: string | null
  driver?: string
}
