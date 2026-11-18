export default {
  extendMethods() {
    return {
      async revertDraftToPublished(superRevert, req, draft, options) {
        const reverted = await superRevert(req, draft, options)
        // The archive hook still needs the draft when there was no publication to revert to.
        return options?.overrides?.archived === true ? reverted || draft : reverted
      },
    }
  },
}
