import type { RouteLocationRaw, Router } from 'vue-router'
import type { RouteTarget } from './contracts'

export function withCurrentQuery(target: RouteTarget, router: Router): RouteLocationRaw {
  const currentQuery = router.currentRoute.value.query
  if (Object.keys(currentQuery).length === 0) return target as RouteLocationRaw

  if (typeof target !== 'string') {
    return { ...target, query: { ...currentQuery, ...target.query } } as RouteLocationRaw
  }

  const resolved = router.resolve(target)
  return { path: resolved.path, hash: resolved.hash, query: { ...currentQuery, ...resolved.query } }
}
