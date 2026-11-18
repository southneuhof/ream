import { policyFor } from '../../../lib/policy.js'

export default {
  options: { localLogin: false },
  extendMethods() {
    return {
      async deserializeUser(superDeserialize, id) {
        const user = await superDeserialize(id)
        const policy = policyFor(user)
        return policy ? { ...user, role: policy.cms } : null
      },
    }
  },
}
