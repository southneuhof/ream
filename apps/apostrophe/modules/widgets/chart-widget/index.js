import { copy, select, list, sectionWidths, heading } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Chart' },
  fields: { add: {
    ...heading,
    chartType: select('Chart type', ['bar', 'line', 'pie', 'donut', 'area']),
    color: select('Color', ['orange', 'blue', 'green', 'red', 'yellow']),
    width: select('Width', sectionWidths, 'lg'),
    items: list('Data points', {
      label: copy('Label', { required: true }), amount: { type: 'float', label: 'Amount', required: true },
    }, 'label'),
  } },
}
