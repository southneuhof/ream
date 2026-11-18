export default {
  middleware() {
    return {
      expressBearerTokenMiddleware(req, res, next) {
        next()
      },
    }
  },
}
