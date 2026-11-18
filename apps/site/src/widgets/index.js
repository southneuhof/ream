import Image from './Image.astro'
import RichText from '../hkr/media/RichText.astro'
import HeroBannerTwo from '../../../apostrophe/modules/widgets/hero-banner-two-widget/Widget.astro'
import GeneralHeroBanner from '../../../apostrophe/modules/widgets/general-hero-banner-widget/Widget.astro'
import GeneralBanner from '../../../apostrophe/modules/widgets/general-banner-widget/Widget.astro'
import ContentDefault from '../../../apostrophe/modules/widgets/content-default-widget/Widget.astro'
import TextBanner from '../../../apostrophe/modules/widgets/text-banner-widget/Widget.astro'
import ContentBanner from '../../../apostrophe/modules/widgets/content-banner-widget/Widget.astro'
import SingleMedia from '../../../apostrophe/modules/widgets/single-media-widget/Widget.astro'
import ContentGallery from '../../../apostrophe/modules/widgets/content-gallery-widget/Widget.astro'
import GridKeyHighlights from '../../../apostrophe/modules/widgets/grid-key-highlights-widget/Widget.astro'
import QuoteGallery from '../../../apostrophe/modules/widgets/quote-gallery-widget/Widget.astro'
import QuickAccess from '../../../apostrophe/modules/widgets/quick-access-widget/Widget.astro'
import Chart from '../../../apostrophe/modules/widgets/chart-widget/Widget.astro'
import ManagementDirectory from '../../../apostrophe/modules/widgets/management-directory-widget/Widget.astro'
import Carousel from '../../../apostrophe/modules/widgets/carousel-widget/Widget.astro'
import DataList from '../../../apostrophe/modules/widgets/data-list-widget/Widget.astro'
import ProjectCategories from '../../../apostrophe/modules/widgets/project-categories-widget/Widget.astro'
import PopupBanner from '../../../apostrophe/modules/widgets/popup-banner-widget/Widget.astro'
import Testimonials from '../../../apostrophe/modules/widgets/testimonials-widget/Widget.astro'
import ProjectList from '../../../apostrophe/modules/widgets/project-list-widget/Widget.astro'
import ProjectHighlightList from '../../../apostrophe/modules/widgets/project-highlight-list-widget/Widget.astro'
import ProductShowcase from '../../../apostrophe/modules/widgets/product-showcase-widget/Widget.astro'
import LocationMap from '../../../apostrophe/modules/widgets/location-map-widget/Widget.astro'
import Form from '../../../apostrophe/modules/widgets/form-widget/Widget.astro'
import Calculator from '../../../apostrophe/modules/widgets/calculator-widget/Widget.astro'
import FloatingContactButton from '../../../apostrophe/modules/widgets/floating-contact-button-widget/Widget.astro'
import ArticleList from '../../../apostrophe/modules/widgets/article-list-widget/Widget.astro'
import ArticleHighlights from '../../../apostrophe/modules/widgets/article-highlights-widget/Widget.astro'
import TextBlock from '../../../apostrophe/modules/widgets/text-block-widget/Widget.astro'

export default {
  '@apostrophecms/image': Image,
  '@apostrophecms/rich-text': RichText,
  'hero-banner-two': HeroBannerTwo,
  'general-hero-banner': GeneralHeroBanner,
  'general-banner': GeneralBanner,
  'content-default': ContentDefault,
  'text-banner': TextBanner,
  'content-banner': ContentBanner,
  'single-media': SingleMedia,
  'content-gallery': ContentGallery,
  'grid-key-highlights': GridKeyHighlights,
  'quote-gallery': QuoteGallery,
  'quick-access': QuickAccess,
  'chart': Chart,
  'management-directory': ManagementDirectory,
  'carousel': Carousel,
  'data-list': DataList,
  'project-categories': ProjectCategories,
  'popup-banner': PopupBanner,
  'testimonials': Testimonials,
  'project-list': ProjectList,
  'project-highlight-list': ProjectHighlightList,
  'product-showcase': ProductShowcase,
  'location-map': LocationMap,
  'form': Form,
  'calculator': Calculator,
  'floating-contact-button': FloatingContactButton,
  'article-list': ArticleList,
  'article-highlights': ArticleHighlights,
  'text-block': TextBlock,
}
