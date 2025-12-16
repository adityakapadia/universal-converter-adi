const { validateFileType } = require('../utils/validation');

/**
 * Base class for all file converters
 * All converters must extend this class and implement the required methods
 */
class BaseConverter {
    constructor() {
        this.name = 'base';
        this.fromFormat = null;
        this.toFormat = null;
    }

    /**
     * Convert file from one format to another
     * @param {string} inputPath - Path to input file
     * @param {string} outputPath - Path for output file/directory
     * @param {Object} options - Conversion options
     * @param {Function} options.progressCallback - Progress update callback
     * @param {string} options.originalFilename - Original filename for output naming
     * @param {number} options.quality - Quality setting (if applicable)
     * @returns {Promise<Object>} - Conversion result with outputPath, filename, etc.
     */
    async convert(inputPath, outputPath, options = {}) {
        throw new Error(`convert() must be implemented by ${this.constructor.name}`);
    }

    /**
     * Validate input file
     * @param {string} inputPath - Path to input file
     * @returns {Promise<{valid: boolean, type: string|null, error: string|null}>}
     */
    async validate(inputPath) {
        const fileType = await validateFileType(inputPath, this.getSupportedInputTypes());
        return fileType;
    }

    /**
     * Get supported input MIME types
     * @returns {string[]}
     */
    getSupportedInputTypes() {
        return [];
    }

    /**
     * Get supported output MIME types
     * @returns {string[]}
     */
    getSupportedOutputTypes() {
        return [];
    }

    /**
     * Get converter metadata
     * @returns {Object}
     */
    getMetadata() {
        return {
            name: this.name,
            fromFormat: this.fromFormat,
            toFormat: this.toFormat,
            version: '1.0.0',
            description: `Convert ${this.fromFormat} to ${this.toFormat}`
        };
    }

    /**
     * Estimate processing time for a file
     * @param {number} fileSizeBytes - File size in bytes
     * @returns {number} - Estimated time in milliseconds
     */
    estimateProcessingTime(fileSizeBytes) {
        // Default: 1 second per MB
        const fileSizeMB = fileSizeBytes / (1024 * 1024);
        return 1000 + (fileSizeMB * 1000);
    }
}

module.exports = BaseConverter;
