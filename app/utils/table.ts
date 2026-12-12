/** Column definition for <DataTable>. */
export interface TableColumn {
  key: string
  label: string
  align?: 'start' | 'end' | 'center'
  sortable?: boolean
  /** First sort direction when the column is clicked. */
  firstDir?: 'asc' | 'desc'
  /** Hide on narrow screens. */
  hideBelow?: 'sm' | 'md' | 'lg'
  class?: string
  width?: string
}
export interface TableSort { key: string; dir: 'asc' | 'desc' }

/** Read a sort from the query string ("price" / "-price"), falling back to a default. */
export function parseSort(value: unknown, fallback: TableSort | null = null): TableSort | null {
  if (typeof value !== 'string' || !value) return fallback
  return value.startsWith('-') ? { key: value.slice(1), dir: 'desc' } : { key: value, dir: 'asc' }
}
export const sortParam = (s: TableSort | null) => (s ? `${s.dir === 'desc' ? '-' : ''}${s.key}` : undefined)
