import type { RouteLocationRaw, Router } from 'vue-router'
import type { RouteTarget } from './contracts'

export function withCurrentQuery(target: RouteTarget, router: Router): RouteLocationRaw {
  const currentQuery = router.currentRoute.value.query
  if (!Object.keys(currentQuery).length) return target as RouteLocationRaw
  if (typeof target !== 'string') return { ...target, query: { ...currentQuery, ...target.query } } as RouteLocationRaw
  const { path, hash, query } = router.resolve(target)
  return { path, hash, query: { ...currentQuery, ...query } }
}
