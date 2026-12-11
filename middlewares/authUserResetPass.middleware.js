const jwt = require('jsonwebtoken');
const secretKey = process.env.JWT_PRIVATE_KEY; // Clave secreta

const RESET_PASSWORD_PURPOSE = 'reset-password'

// errorPages.ejs espera { err, errorInfo: { flag } }
const renderError = (res, dirNumber, message) => {
  const err = new Error(message)
  return res.status(401).render('errorPages', {
    err,
    errorInfo: { msgErr: err, flag: dirNumber }
  })
}

// Middleware para verificar el token de reseteo de password.
// El token llega por query (?token=, link del email) o en el body (campo oculto del formulario).
// Sólo se aceptan tokens emitidos para reseteo de password (no los de login).
function ensureAuthenticated(req, res, next) {
  const token = req.query.token || req.body?.token

  if (!token) {
    return renderError(res, 401, 'Token de reseteo ausente')
  }

  try {
    const decoded = jwt.verify(token, secretKey);

    if (decoded.purpose !== RESET_PASSWORD_PURPOSE || !decoded.id) {
      return renderError(res, 498, 'Token inválido')
    }

    req.user = decoded; // Almacena la información del usuario en el objeto de solicitud
    req.resetToken = token
    next();

  } catch (error) {
    return renderError(res, 498, 'Token inválido o vencido')
  }
}

// El id de la URL debe coincidir con el id del token: un token sólo sirve para su propio usuario.
function ensureSameUserAsToken(req, res, next) {
  if (!req.user || String(req.user.id) !== String(req.params.id)) {
    return renderError(res, 401, 'El token no corresponde a este usuario')
  }
  next();
}

module.exports = { 
    ensureAuthenticated,
    ensureSameUserAsToken,
    RESET_PASSWORD_PURPOSE
}
