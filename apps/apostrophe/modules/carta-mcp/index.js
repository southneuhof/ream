import { createMcpHandler } from '@modelcontextprotocol/server'
import { toNodeHandler } from '@modelcontextprotocol/node'
import { createEditorialMcp } from '../../lib/editorial-mcp.js'
import { editorialMcpAuth, mcpMetadataPath, mcpPath } from '../../lib/mcp-auth.js'
import { policyFor } from '../../lib/policy.js'

export default {
  options: { csrfExceptions: [mcpPath] },
  routes(self) {
    const auth = editorialMcpAuth(process.env)

    async function handle(req, res, next) {
      res.set('Cache-Control', 'private, no-store')
      if (!auth) return res.sendStatus(404)
      if (!auth.accepts(req)) return res.sendStatus(403)

      if (auth.verify) {
        const presented = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') ?? '')?.[1]
        if (!presented || !await auth.verify(presented)) {
          return res.set('WWW-Authenticate', auth.challenge).sendStatus(401)
        }
      }
      try {
        const user = await self.apos.user.find(self.apos.task.getReq(), { username: auth.username, disabled: { $ne: true } }).toObject()
        const policy = policyFor(user)
        if (!policy) return res.sendStatus(403)
        const handler = createMcpHandler(() => createEditorialMcp(self, { ...user, role: policy.cms }))
        await toNodeHandler(handler)(req, res, req.method === 'POST' ? req.body : undefined)
      } catch (error) {
        next(error)
      }
    }

    return {
      get: {
        [mcpPath]: handle,
        [mcpMetadataPath]: (req, res) => {
          if (!auth?.metadata) return res.sendStatus(404)
          if (!auth.accepts(req)) return res.sendStatus(403)
          return res.json(auth.metadata)
        },
      },
      post: { [mcpPath]: handle },
      delete: { [mcpPath]: handle },
    }
  },
}
