const { fileTypeFromBuffer } = require('file-type');
const fs = require('fs').promises;
const path = require('path');

/**
 * Validates file type using magic bytes
 * @param {string} filePath - Path to file
 * @param {string[]} allowedTypes - Array of allowed MIME types
 * @returns {Promise<{valid: boolean, type: string|null, error: string|null}>}
 */
async function validateFileType(filePath, allowedTypes) {
    try {
        const buffer = await fs.readFile(filePath);
        const fileType = await fileTypeFromBuffer(buffer);

        if (!fileType) {
            return {
                valid: false,
                type: null,
                error: 'Unable to determine file type'
            };
        }

        if (!allowedTypes.includes(fileType.mime)) {
            return {
                valid: false,
                type: fileType.mime,
                error: `Invalid file type: ${fileType.mime}. Expected: ${allowedTypes.join(', ')}`
            };
        }

        return {
            valid: true,
            type: fileType.mime,
            error: null
        };
    } catch (error) {
        return {
            valid: false,
            type: null,
            error: error.message
        };
    }
}

/**
 * Validates file size
 * @param {number} fileSize - Size in bytes
 * @param {number} maxSize - Maximum allowed size in bytes
 * @returns {boolean}
 */
function validateFileSize(fileSize, maxSize) {
    return fileSize > 0 && fileSize <= maxSize;
}

/**
 * Sanitizes filename to prevent path traversal
 * @param {string} filename - Original filename
 * @returns {string} - Sanitized filename
 */
function sanitizeFilename(filename) {
    return path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
}

module.exports = {
    validateFileType,
    validateFileSize,
    sanitizeFilename
};
