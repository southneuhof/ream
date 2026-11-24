<script setup lang="ts">
import type { Master, masterFamily } from '@carta/contracts'
import { ListView } from '@southneuhof/loom'
import Chip from '@southneuhof/loom/components/base/Chip.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import { RouterLink, useRoute } from 'vue-router'
import type { z } from 'zod'
import { formatDate } from '../../hkr/media/format-date'
import { useContentLocale } from '../framework/content-locale'
import { masterPublicationStatus } from '../master-data'
import { masters } from '../master-resources'

type ArticleFamily = z.output<typeof masterFamily>

const route = useRoute()
const { localeQuery } = useContentLocale()
const list = masters.articles.list({ context: {} })

function matchArticle(family: ArticleFamily, term: unknown): ArticleFamily {
  const search = typeof term === 'string' ? term.trim().toLowerCase() : ''
  if (family.title.toLowerCase().includes(search)) return family
  const match = family.variants.find(article => article.title.toLowerCase().includes(search))
  return match ? { ...family, ...match } : family
}

function articleRoute(article: Master) {
  return { name: 'articles-detail', params: { id: article.id }, query: { ...route.query, ...localeQuery(article.locale) } }
}
</script>

<template>
  <div class="articles-list">
    <ListView
      v-bind="list"
      title="Articles"
      :detail-route="false"
      :update-route="false"
      :record-identity="record => ({ id: record.id, locale: record.locale })"
      :export="false"
    >
      <template #collection="{ records, query, rowActions }">
        <div class="grid grid-cols-1 gap-x-6 gap-y-9 py-2 sm:grid-cols-2 xl:grid-cols-3">
          <article v-for="article in records.map(family => matchArticle(family, query.search))" :key="article.id" class="article-card relative isolate flex min-w-0 flex-col rounded-xl">
            <div class="relative grid aspect-square w-full place-items-center overflow-hidden rounded-xl bg-surface-container-high text-on-surface-variant">
              <img v-if="article.thumbnail" :src="article.thumbnail" alt="" draggable="false" class="pointer-events-none absolute inset-0 h-full w-full object-cover" />
              <Icon v-else name="image" size="xl" aria-hidden="true" />
            </div>
            <div class="flex min-w-0 flex-1 flex-col gap-2 px-4 pb-3 pt-4">
              <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-on-surface-variant">
                <span v-if="article.publishedOn" class="inline-flex items-center gap-1.5">
                  <Icon name="calendar" size="sm" aria-hidden="true" />
                  <time :datetime="article.publishedOn">{{ formatDate(article.publishedOn, 'en') }}</time>
                </span>
                <span v-if="article.publishedOn && article.categoryTitles.length" aria-hidden="true">·</span>
                <span v-if="article.categoryTitles.length" :title="article.categoryTitles.join(', ')" class="font-medium">
                  {{ article.categoryTitles[0] }}<template v-if="article.categoryTitles.length > 1">, +{{ article.categoryTitles.length - 1 }}</template>
                </span>
              </div>
              <h2 class="font-semibold leading-snug">
                <RouterLink :to="articleRoute(article)" class="article-link line-clamp-2" :title="article.title">
                  {{ article.title }}
                </RouterLink>
              </h2>
              <p v-if="article.excerpt" class="line-clamp-2 text-sm text-on-surface-variant">{{ article.excerpt }}</p>
              <div class="mt-auto flex items-center justify-between gap-2">
                <Chip variant="tonal" :color="article.modified && article.published ? 'warning' : 'neutral'" class="text-xs">
                  {{ masterPublicationStatus(article) }}
                </Chip>
                <div class="relative z-20">
                  <component :is="rowActions" :record="article" />
                </div>
              </div>
            </div>
          </article>
        </div>
      </template>
    </ListView>
  </div>
</template>

<style scoped>
.articles-list :deep(button[aria-label="Columns"]) {
  display: none;
}

.article-link::after {
  position: absolute;
  inset: 0;
  z-index: 10;
  border-radius: 0.75rem;
  background-color: transparent;
  transition: background-color 180ms ease-out;
  content: '';
}

@media (hover: hover) {
  .article-card:hover .article-link::after {
    background-color: color-mix(in srgb, currentColor 7%, transparent);
  }
}

@media (prefers-reduced-motion: reduce) {
  .article-link::after {
    transition: none;
  }
}

.article-link:focus-visible {
  outline: none;
}

.article-link:focus-visible::after {
  outline: 2px solid currentColor;
  outline-offset: 4px;
}
</style>
