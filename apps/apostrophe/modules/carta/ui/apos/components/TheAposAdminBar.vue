<template>
  <div
    data-apos-test="adminBar"
    class="apos-admin-bar-wrapper"
    :class="themeClass"
  >
    <div ref="spacer" class="apos-admin-bar-spacer" />
    <nav
      ref="adminBar"
      class="apos-admin-bar"
      :class="getAdminDirectionClass"
      aria-label="Apostrophe Admin Bar"
    >
      <div class="editor-toolbar">
        <div v-if="embedded" class="editor-toolbar__back">
          <AposButton
            type="subtle"
            :modifiers="['small', 'no-motion']"
            icon="arrow-left-icon"
            icon-only
            label="Back to Admin Panel"
            tooltip="Back to Admin Panel"
            @click="returnToAdminPanel"
          />
        </div>
        <TheAposContextBar ref="contextBar" @visibility-changed="setSpacer" />
        <TheAposAdminBarLocale
          v-if="hasLocales"
          class="editor-toolbar__locale"
        />
      </div>
      <component
        v-for="bar in bars"
        :key="bar.id"
        :is="bar.componentName"
        v-bind="bar.props || {}"
      />
    </nav>
  </div>
</template>

<script>
import { mapState } from 'pinia'
import TheAposContextBar from 'Modules/@apostrophecms/admin-bar/components/TheAposContextBar.vue'
import TheAposContextModeAndSettings from 'Modules/@apostrophecms/admin-bar/components/TheAposContextModeAndSettings.vue'
import AposThemeMixin from 'Modules/@apostrophecms/ui/mixins/AposThemeMixin'
import { useModalStore } from 'Modules/@apostrophecms/ui/stores/modal'

const isEmbeddedArticle = context => window.frameElement && context.type === 'hkr-article'
const articleModeChanges = new WeakSet()

const editorContextBar = {
  ...TheAposContextBar,
  components: {
    ...TheAposContextBar.components,
    TheAposContextModeAndSettings: {
      ...TheAposContextModeAndSettings,
      computed: {
        ...TheAposContextModeAndSettings.computed,
        canSwitchToPreviewMode() {
          return !isEmbeddedArticle(this.context) &&
            TheAposContextModeAndSettings.computed.canSwitchToPreviewMode.call(this)
        },
      },
    },
  },
  methods: {
    ...TheAposContextBar.methods,
    async switchDraftMode(mode) {
      const nativeSwitch = TheAposContextBar.methods.switchDraftMode
      if (!isEmbeddedArticle(this.context)) return nativeSwitch.call(this, mode)
      if (mode === this.draftMode || articleModeChanges.has(this)) return
      articleModeChanges.add(this)
      try {
        await this.flushSaves()
        const { aposDocId } = this.context
        const version = await apos.http.get(`${this.action}/${aposDocId}`, {
          qs: { aposMode: mode, aposLocale: apos.i18n.locale },
          busy: true,
        })
        if (!version._url) throw new Error('Missing article URL')
        const url = new URL(version._url, window.location.href)
        if (url.origin !== window.location.origin) throw new Error('Unexpected article origin')
        url.searchParams.set('aposMode', mode)
        url.searchParams.set('cartaFrame', '1')
        if (mode === 'draft') url.searchParams.set('cartaEdit', '1')
        await this.unlock()
        this.locked = false
        await this.onContextEditing(false)
        // A fresh page lets Apostrophe mount the matching article and area editors together.
        window.sessionStorage.setItem('aposLastBaseContext', JSON.stringify({
          aposDocId, draftMode: mode, editMode: mode === 'draft',
        }))
        window.location.replace(url.href)
      } catch (error) {
        articleModeChanges.delete(this)
        await apos.alert({
          heading: error.status === 404 ? 'apostrophe:doesNotExistYet' : 'apostrophe:error',
          description: 'apostrophe:unableToSwitchModes',
        })
      }
    },
    async switchEditMode(editing) {
      if (editing && this.draftMode === 'published' && isEmbeddedArticle(this.context)) {
        return this.switchDraftMode('draft')
      }
      return TheAposContextBar.methods.switchEditMode.call(this, editing)
    },
  },
  async mounted() {
    const frame = window.frameElement
    if (!frame) return TheAposContextBar.mounted.call(this)

    const reveal = () => frame.dispatchEvent(new Event('carta-editor-ready'))
    apos.bus.$on('modal-launched', reveal)
    try {
      await TheAposContextBar.mounted.call(this)
      await this.$nextTick()
      reveal()
    } catch (error) {
      frame.dispatchEvent(new Event('carta-editor-error'))
      throw error
    } finally {
      apos.bus.$off('modal-launched', reveal)
    }
  },
}

export default {
  name: 'TheAposAdminBar',
  components: { TheAposContextBar: editorContextBar },
  mixins: [AposThemeMixin],
  props: {
    items: {
      type: Array,
      required: true,
    },
  },
  computed: {
    ...mapState(useModalStore, ['getAdminDirectionClass', 'stack']),
    bars() {
      return window.apos.adminBar.bars
    },
    embedded() {
      return !!window.frameElement
    },
    hasLocales() {
      return Object.keys(window.apos.i18n.locales).length > 1
    },
  },
  mounted() {
    this.setSpacer()
    if (this.embedded) document.body.classList.add('carta-embedded-editor')
    if (window.parent !== window) window.cartaEditor = { leave: this.leaveEditor }
    this.toolbarSize = new ResizeObserver(this.setSpacer)
    this.toolbarSize.observe(this.$refs.adminBar)
    window.navigation?.addEventListener('navigate', this.onNavigate)
    window.addEventListener('pagehide', this.releasePageLock)
    window.addEventListener('pageshow', this.restorePageLock)
  },
  beforeUnmount() {
    document.body.classList.remove('carta-embedded-editor')
    if (window.cartaEditor?.leave === this.leaveEditor) delete window.cartaEditor
    this.toolbarSize.disconnect()
    window.navigation?.removeEventListener('navigate', this.onNavigate)
    window.removeEventListener('pagehide', this.releasePageLock)
    window.removeEventListener('pageshow', this.restorePageLock)
  },
  methods: {
    returnToAdminPanel() {
      window.frameElement?.dispatchEvent(new CustomEvent('carta-editor-back', {
        detail: window.apos.adminBar.context?.type,
      }))
    },
    setSpacer() {
      const height = this.$refs.adminBar.offsetHeight
      window.apos.adminBar.height = height
      this.$refs.spacer.style.height = `${height}px`
      apos.bus.$emit('admin-menu-height-changed')
    },
    onNavigate(event) {
      this.reloading = event.navigationType === 'reload'
    },
    async leaveEditor() {
      const editor = this.$refs.contextBar
      if (this.stack.length || editor.editing || editor.saving || editor.patchesSinceSave.length ||
          (editor.editMode && !editor.locked)) return false

      await editor.unlock()
      clearTimeout(editor.lockTimeout)
      editor.locked = false
      return true
    },
    releasePageLock() {
      const contextBar = this.$refs.contextBar
      const { tabId } = window.apos.adminBar
      if (this.reloading || !contextBar.locked || !contextBar.lockApiUrl || !tabId) return

      clearTimeout(contextBar.lockTimeout)
      const url = new URL(contextBar.lockApiUrl, window.location.href)
      url.searchParams.set('aposMode', 'draft')
      this.lockRelease = fetch(url, {
        method: 'PATCH',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ _advisoryLock: { tabId, lock: false } }),
      }).catch(() => {})
    },
    async restorePageLock(event) {
      if (!event.persisted || !this.lockRelease) return

      await this.lockRelease
      this.lockRelease = null
      const contextBar = this.$refs.contextBar
      await contextBar.lockRefreshing
      clearTimeout(contextBar.lockTimeout)
      contextBar.locked = false
      if (contextBar.editMode && !await contextBar.lock(contextBar.lockApiUrl)) {
        contextBar.lockNotAvailable()
      }
    },
  },
}
</script>

<style lang="scss" scoped>
:global(.carta-embedded-editor #apos-busy .apos-busy) {
  background: transparent;
}

:global(.carta-embedded-editor #apos-busy .apos-busy:not(.apos-is-busy)) {
  transition: none;
}

:global(.carta-embedded-editor #apos-busy .apos-busy__spinner) {
  box-sizing: border-box;
  width: 44px;
  height: 44px;
  padding: 10px;
  border: 1px solid var(--a-base-9);
  border-radius: 50%;
  background: var(--a-background-primary);
  box-shadow: 0 4px 14px rgb(0 0 0 / 12%);
}

.apos-admin-bar-wrapper {
  z-index: $z-index-admin-bar;
  position: relative;
}

.apos-admin-bar {
  position: fixed;
  inset: 0 0 auto;
  background: var(--a-background-primary);
}

.editor-toolbar {
  display: flex;
  align-items: center;
  min-height: 55px;
  padding-inline: 20px;
  line-height: var(--a-line-base);
  border-bottom: 1px solid var(--a-base-9);
}

.editor-toolbar__back {
  flex-shrink: 0;
  margin-inline-end: 8px;
  padding-inline-end: 8px;
  border-inline-end: 1px solid var(--a-base-9);
}

.editor-toolbar:not(:has(.apos-admin-bar__row--utils, .editor-toolbar__locale)) {
  display: none;
}

:deep(.apos-admin-bar__row--utils) {
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
}

:deep(.apos-admin-bar__control-set) {
  @include type-base;

  & {
    display: flex;
    width: 100%;
    height: 100%;
  }
}

.editor-toolbar__locale {
  flex-shrink: 0;
  margin-inline: 12px 0;
  padding-inline: 0;

  &::before,
  &::after {
    content: none;
  }
}

@media (max-width: 720px) {
  .editor-toolbar {
    padding: 6px 12px;
    flex-wrap: wrap;
    gap: 4px;
  }

  :deep(.apos-admin-bar__row--utils) {
    flex-wrap: wrap;
    gap: 4px 12px;
  }

  :deep(.apos-admin-bar__control-group) {
    flex: 0 1 auto;
  }
}

:deep(.flip-enter) {
  transform: translateY(-20%);
  opacity: 0;
}

:deep(.flip-leave) {
  transform: translateY(0);
  opacity: 1;
}

:deep(.flip-enter-to) {
  transform: translateY(0);
  opacity: 1;
}

:deep(.flip-leave-to) {
  transform: translateY(20%);
  opacity: 0;
}

:deep(.flip-enter-active), :deep(.flip-leave-active) {
  transition: all 200ms;

  &.apos-admin-bar__control-set__group {
    position: absolute;
  }
}
</style>
