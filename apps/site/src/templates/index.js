import Page from './Page.astro'
import NotFound from './NotFound.astro'
import Article from '../hkr/media/Article.astro'
import ArticleIndex from '../hkr/media/ArticleIndex.astro'

export default {
  '@apostrophecms/home-page:page': Page,
  'standard-page:page': Page,
  'hkr-page:page': Page,
  'hkr-article-page:show': Article,
  'hkr-article-page:index': ArticleIndex,
  '@apostrophecms/page:notFound': NotFound,
  'apos-fetch-error': NotFound,
}
