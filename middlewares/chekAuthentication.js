const ContainerUsers = require('../daos/usuarios/UsuariosDaoFactory.js')
const containerUser = ContainerUsers.getDaoUsers()

// Exige una sesión iniciada (req.session.username lo setea users.login).
// Si no hay sesión, o el usuario ya no existe / está inactivo, redirige al login.
const checkAuthentication = async (req, res, next) => {
    const username = req.session?.username

    if (!username) {
        return res.redirect('/api/auth/login')
    }

    try {
        const userInfo = await containerUser.getUserByUsername(username)

        if (!userInfo || !userInfo.status || userInfo.visible === false) {
            return req.session.destroy(() => res.redirect('/api/auth/login'))
        }

        res.locals.username = username
        res.locals.userInfo = userInfo
        next()

    } catch (err) {
        err.dirNumber = 500
        next(err)
    }
}

module.exports = {
    checkAuthentication
}
