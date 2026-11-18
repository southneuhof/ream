<template>
  <AposButton
    v-if="pagesUrl"
    type="subtle"
    :modifiers="['small', 'no-motion']"
    icon="arrow-left-icon"
    icon-only
    label="Back to Admin Panel"
    tooltip="Back to Admin Panel"
    @click="returnToAdminPanel"
  />
</template>

<script>
function releasePageLock() {
  const { context, contextId, editMode, tabId } = apos.adminBar
  if (!editMode || !contextId || !tabId) return
  const { action } = apos.modules[context?.type === 'hkr-article' ? 'hkr-article' : '@apostrophecms/page']
  const id = encodeURIComponent(contextId)
  void fetch(`${action}/${id}?aposMode=draft`, {
    method: 'PATCH',
    keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ _advisoryLock: { tabId, lock: false } }),
  }).catch(() => {})
}

export default {
  name: 'AposLogoPadless',
  computed: {
    pagesUrl() {
      if (apos.adminBar?.context?.type === 'hkr-article' && apos.carta?.articlesUrl) return apos.carta.articlesUrl
      return apos.carta?.pagesUrl
    },
  },
  methods: {
    returnToAdminPanel() {
      window.addEventListener('pagehide', releasePageLock, { once: true })
      window.location.assign(this.pagesUrl)
    },
  },
}
</script>
