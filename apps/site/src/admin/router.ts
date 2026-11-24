import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { adminPath } from '@carta/contracts'
import Login from './views/Login.vue'
import Pages from './views/Pages.vue'
import Record from './views/Record.vue'
import AuthenticatedLayout from './layouts/AuthenticatedLayout.vue'
import PublicLayout from './layouts/PublicLayout.vue'
import { allows, refreshSession, session, sessionError } from './session'
import { masterEntries, masterPermission } from './master-data'
import { dashboardReports } from './manifest/navigation'

export const router = createRouter({
  history: createWebHistory(adminPath),
  routes: [
    {
      path: '/login',
      component: PublicLayout,
      children: [{ path: '', name: 'login', component: Login }],
    },
    {
      path: '/',
      component: AuthenticatedLayout,
      children: [
        { path: '', redirect: { name: 'pages' } },
        { path: 'editor', name: 'editor', component: () => import('./views/Editor.vue'), meta: { permission: 'pages.edit', editorPane: true } },
        { path: 'pages', name: 'pages', component: Pages, meta: { permission: 'pages.read' } },
        { path: 'pages/:id/edit', name: 'page-edit', component: Record, props: true, meta: { permission: 'pages.manage' } },
        { path: 'dashboard', redirect: dashboardReports.search.to },
        { path: 'dashboard/search', name: dashboardReports.search.to.name, component: () => import('./views/analytics/SearchPerformance.vue'), meta: { permission: dashboardReports.search.permission } },
        { path: 'dashboard/acquisition', name: dashboardReports.acquisition.to.name, component: () => import('./views/analytics/Acquisition.vue'), meta: { permission: dashboardReports.acquisition.permission } },
        { path: 'analytics/search', redirect: dashboardReports.search.to },
        { path: 'analytics/acquisition', redirect: dashboardReports.acquisition.to },
        { path: 'editorial', redirect: { name: 'articles' } },
        { path: 'editorial/articles/:id', name: 'articles-detail', component: () => import('./views/ArticleEditor.vue'),
          props: true, meta: { permission: masterPermission, editorPane: true } },
        ...masterEntries.flatMap<RouteRecordRaw>(({ kind, section }) => {
          const path = `${section}/${kind}`
          const routes = [
            { path, name: kind, component: kind === 'articles' ? () => import('./views/Articles.vue') : () => import('./views/Masters.vue'),
              props: kind === 'articles' ? false : { kind }, meta: { permission: masterPermission } },
            { path: `${path}/new`, name: kind + '-new', component: () => import('./views/MasterForm.vue'), props: { kind }, meta: { permission: masterPermission } },
            kind === 'articles'
              ? { path: `${path}/:id/edit`, name: 'articles-edit', redirect: { name: 'articles-detail' } }
              : { path: `${path}/:id/edit`, name: kind + '-edit', component: () => import('./views/MasterForm.vue'),
                props: route => ({ kind, id: route.params.id }), meta: { permission: masterPermission } },
          ] satisfies RouteRecordRaw[]
          if (section === 'masters') return routes
          return [...routes, ...routes.map(({ path, name }) => ({
            path: path.replace(/^editorial\//, 'masters/'), redirect: { name },
          }))]
        }),
        { path: 'accounts', name: 'accounts', component: () => import('./views/Accounts.vue'), meta: { permission: 'accounts.manage' } },
        { path: 'accounts/new', name: 'account-new', component: () => import('./views/AccountForm.vue'), meta: { permission: 'accounts.manage' } },
        { path: 'accounts/:id/edit', name: 'account-edit', component: () => import('./views/AccountForm.vue'), props: true, meta: { permission: 'accounts.manage' } },
        { path: 'roles', name: 'roles', component: () => import('./views/Roles.vue'), meta: { permission: 'accounts.manage' } },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: { name: 'pages' } },
  ],
})

router.beforeEach(async to => {
  if (!session.value) await refreshSession()
  if (sessionError.value) return
  if (to.name === 'login') return session.value?.account ? { name: 'pages' } : undefined
  if (!session.value?.account) return { name: 'login', query: { redirect: to.fullPath } }
  if (typeof to.meta.permission === 'string' && !allows(to.meta.permission)) return { name: 'pages' }
})
