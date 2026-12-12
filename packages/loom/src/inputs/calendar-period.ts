import { defineAsyncComponent } from 'vue'
import { registerOutsideInteractionSelectors } from '../utilities/outside-interaction'
import '@vuepic/vue-datepicker/dist/main.css'

registerOutsideInteractionSelectors(['.dp__menu', '.dp__outer_menu_wrap', '.dp__overlay'])

export const MonthInput = defineAsyncComponent(() => import('../components/inputs/MonthInput.vue'))
export const YearInput = defineAsyncComponent(() => import('../components/inputs/YearInput.vue'))

export const calendarPeriodRenderers = { month: MonthInput, year: YearInput }

declare module '../renderers/formContracts' {
  interface FormRendererComponents {
    month: typeof MonthInput
    year: typeof YearInput
  }
}
