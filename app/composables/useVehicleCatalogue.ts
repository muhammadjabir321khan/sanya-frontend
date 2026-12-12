import type { VehicleGeneration, VehicleMake, VehicleModel, VehicleEngine } from '~/types/api'

/**
 * Cached lookups for the public vehicle catalogue (cascading make → model → generation → engine).
 * State is shared app-wide, so moving between pages doesn't re-fetch.
 */
export function useVehicleCatalogue() {
  const api = useApi()
  const makes = useState<VehicleMake[]>('vc-makes', () => [])
  const models = useState<Record<number, VehicleModel[]>>('vc-models', () => ({}))
  const generations = useState<Record<number, VehicleGeneration[]>>('vc-generations', () => ({}))
  const engines = useState<Record<number, VehicleEngine[]>>('vc-engines', () => ({}))

  async function loadMakes() {
    if (!makes.value.length) makes.value = (await api<VehicleMake[]>('/catalogue/makes', { company: false })).data
    return makes.value
  }

  async function loadModels(makeId: number | null) {
    if (!makeId) return []
    if (!models.value[makeId]) {
      const [m, e] = await Promise.all([
        api<VehicleModel[]>(`/catalogue/makes/${makeId}/models`, { company: false }),
        api<VehicleEngine[]>(`/catalogue/makes/${makeId}/engines`, { company: false }),
      ])
      models.value = { ...models.value, [makeId]: m.data }
      engines.value = { ...engines.value, [makeId]: e.data }
    }
    return models.value[makeId]!
  }

  async function loadGenerations(modelId: number | null) {
    if (!modelId) return []
    if (!generations.value[modelId]) {
      const g = await api<VehicleGeneration[]>(`/catalogue/models/${modelId}/generations`, { company: false })
      generations.value = { ...generations.value, [modelId]: g.data }
    }
    return generations.value[modelId]!
  }

  return { makes, models, generations, engines, loadMakes, loadModels, loadGenerations }
}
