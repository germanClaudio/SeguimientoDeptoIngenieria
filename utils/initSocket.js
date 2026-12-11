const ContainerMessages = require("../daos/mensajes/MensajesDaoFactory.js")
const containerMsg = ContainerMessages.getDaoMsg()

const ContainerClients = require("../daos/clientes/ClientesDaoFactory.js")
const containerClient = ContainerClients.getDao()

const ContainerProjects = require("../daos/proyectos/ProyectosDaoFactory.js")
const containerProject = ContainerProjects.getDao()

const ContainerUsers = require("../daos/usuarios/UsuariosDaoFactory.js")
const containerUser = ContainerUsers.getDaoUsers()

// Campos que nunca deben salir del servidor por el socket
const SENSITIVE_USER_FIELDS = ['password']

const sanitizeUser = (user) => {
    if (!user || user instanceof Error) return user
    const plain = typeof user.toObject === 'function' ? user.toObject() : { ...user }
    SENSITIVE_USER_FIELDS.forEach(field => delete plain[field])
    return plain
}

const sanitizeUsers = (users) => Array.isArray(users) ? users.map(sanitizeUser) : []

const getSafeUsers = async () => sanitizeUsers(await containerUser.getAllUsers())

// Autenticacion: solo se aceptan sockets con una sesion de Express valida
// (la sesion se comparte con io.engine.use(sessionMiddleware) en server.js)
const socketAuth = async (socket, next) => {
    try {
        const username = socket.request.session?.username
        if (!username) {
            return next(new Error('No autorizado'))
        }
        const user = await containerUser.getUserByUsername(username)
        if (!user || user instanceof Error || user.status === false) {
            return next(new Error('No autorizado'))
        }
        socket.data.user = sanitizeUser(user)
        next()
    } catch (error) {
        console.error('Error autenticando socket: ', error)
        next(new Error('No autorizado'))
    }
}

const isAdmin = (socket) => socket.data.user?.admin === true

const initSocket = (io) => {
    io.use(socketAuth)

    io.on("connection", async (socket) => {
        const currentUser = socket.data.user
        console.log(`Usuario conectado por socket: ${currentUser.username}`)

        // Envuelve los handlers para que un error no tumbe el proceso
        const on = (event, handler, { adminOnly = false } = {}) => {
            socket.on(event, async (...args) => {
                if (adminOnly && !isAdmin(socket)) {
                    console.warn(`Evento '${event}' rechazado para ${currentUser.username}: requiere admin`)
                    return
                }
                try {
                    await handler(...args)
                } catch (error) {
                    console.error(`Error en evento de socket '${event}': `, error)
                }
            })
        }

        try {
            // --------------------------  Clientes --------------------------------
            socket.emit('clientsAll',
                await containerClient.getAllClients(),
                await getSafeUsers()
            )

            // --------------------------  Projects --------------------------------
            socket.emit('projectsAll',
                await containerProject.getAllProjects(),
                await getSafeUsers()
            )

            socket.emit('projectsAllWon', await getSafeUsers())

            // -----------------------------  Messages -----------------------------
            socket.emit("mensajesAll",
                await containerMsg.getAllMessages(),
                await getSafeUsers()
            )

            //-------------------------------- Users  -----------------------------
            socket.emit('usersAll', await getSafeUsers())
        } catch (error) {
            console.error('Error enviando datos iniciales por socket: ', error)
        }

        // --------------------------  Clientes --------------------------------
        on('newCliente', async (cliente) => {
            if (!cliente || typeof cliente !== 'object') return
            // El creador lo define la sesion, no el navegador
            cliente.creator = [{ uname: currentUser.username }]
            await containerClient.createNewClient(cliente)
            io.sockets.emit('clientsAll', await containerClient.getAllClients())
        })

        on('updateCliente', async (id, cliente) => {
            await containerClient.updateClient(id, cliente)
            io.sockets.emit('clientsAll', await containerClient.getAllClients())
        }, { adminOnly: true })

        on('deleteCliente', async (cliente) => {
            await containerClient.deleteClientById(cliente)
            io.sockets.emit('clientsAll', await containerClient.getAllClients())
        }, { adminOnly: true })

        // Las busquedas solo responden a quien las pidio
        on('searchClienteAll', async (query) => {
            socket.emit('searchClientsAll', await containerClient.getClientBySearching(query))
        })

        on('searchClienteNew', async (query) => {
            socket.emit('searchClientsNew', await containerClient.getClientBySearching(query))
        })

        //-------------------------------- Users  ----------------------------------
        on('newUsuario', async (usuario) => {
            // createNewUser hace process.exit(1) si faltan datos: se valida antes
            if (!usuario || !usuario.username || !usuario.password) return
            await containerUser.createNewUser(usuario)
            io.sockets.emit('usersAll', await getSafeUsers())
        }, { adminOnly: true })

        on('searchUsuarioAll', async (query) => {
            socket.emit('searchUsersAll', sanitizeUsers(await containerUser.getUsersBySearching(query)))
        })

        // -----------------------------  Messages ---------------------------------
        on("newMensaje", async (message) => {
            if (!message || typeof message !== 'object') return
            const text = typeof message.text === 'string' ? message.text.slice(0, 500) : ''
            if (!text.trim()) return

            // El autor sale de la sesion para que nadie pueda escribir en nombre de otro
            const mensaje = {
                author: {
                    email: currentUser.email,
                    name: currentUser.name,
                    lastName: currentUser.lastName,
                    alias: typeof message.author?.alias === 'string'
                        ? message.author.alias.slice(0, 100)
                        : currentUser.username,
                    avatar: currentUser.avatar
                },
                text,
                date: message.date,
                status: true
            }

            await containerMsg.createNewMessage(mensaje)
            io.sockets.emit("mensajesAll",
                await containerMsg.getAllMessages(),
                await getSafeUsers()
            )
        })

        socket.on('disconnect', () => {
            console.log(`Usuario desconectado: ${currentUser.username}`)
        })
    })
}

module.exports = initSocket
