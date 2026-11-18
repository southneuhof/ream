export default {
  options: { pageTree: false },
  extendMethods() {
    return {
      add(superAdd, name, ...args) {
        if (name === '@apostrophecms/login-logout') superAdd(name, ...args)
      },
      getShowAdminBar(superShow, req) {
        return req.user?.cartaRole !== 'viewer' && superShow(req)
      },
    }
  },
}
