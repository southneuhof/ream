import { authorizePageManagement, editsOnlyContent } from '../../../lib/page-authorization.js'

export default {
  extendMethods(self) {
    return {
      localize(superLocalize, req, ...args) {
        // Both the page route and the native batch job call the type manager.
        authorizePageManagement(self.apos, req)
        return superLocalize(req, ...args)
      },
      getBrowserData(superGet, req) {
        const data = superGet(req)
        if (editsOnlyContent(req)) data.canLocalize = false
        return data
      },
      allowedSchema(superSchema, req, ...args) {
        const schema = superSchema(req, ...args)
        return editsOnlyContent(req) ? schema.filter(field => field.name === 'main') : schema
      },
    }
  },
}
