const multer = require('multer')

// Configuración común de multer para las subidas de imágenes.
// Las imágenes se guardan en memoria y luego se comprimen con sharp y se
// suben a Google Cloud Storage (ver utils/uploadFilesToGSC.js), por eso es
// importante limitar su tamaño y cantidad para no agotar la memoria del servidor.

const MB = 1024 * 1024

const imageFileFilter = (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
        cb(null, true)
    } else {
        const err = new Error('Solo se permiten imágenes')
        err.dirNumber = 400
        cb(err)
    }
}

const imageUploadOptions = {
    storage: multer.memoryStorage(),
    fileFilter: imageFileFilter,
    limits: {
        fileSize: parseInt(process.env.UPLOAD_MAX_FILE_SIZE_MB || '10') * MB, // tamaño máximo por archivo
        files: parseInt(process.env.UPLOAD_MAX_FILES || '20'),               // cantidad máxima de archivos por request
        fields: 2000,                                                        // formularios de OCI/OT tienen muchos campos
        fieldSize: 1 * MB,                                                   // tamaño máximo de cada campo de texto
    },
}

module.exports = { imageUploadOptions, imageFileFilter }
