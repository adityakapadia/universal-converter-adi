/**
 * Format Registry - Central registry for all supported formats and converters
 * Singleton pattern to ensure single source of truth
 */
class FormatRegistry {
    constructor() {
        this.formats = new Map();
        this.converters = new Map();
    }

    /**
     * Register a file format
     * @param {string} formatId - Unique format identifier (e.g., 'pdf', 'jpeg')
     * @param {Object} metadata - Format metadata
     */
    registerFormat(formatId, metadata) {
        this.formats.set(formatId, {
            id: formatId,
            ...metadata
        });
    }

    /**
     * Register a converter
     * @param {string} fromFormat - Source format ID
     * @param {string} toFormat - Target format ID
     * @param {Class} converterClass - Converter class (extends BaseConverter)
     */
    registerConverter(fromFormat, toFormat, converterClass) {
        const key = `${fromFormat}-to-${toFormat}`;
        this.converters.set(key, converterClass);
    }

    /**
     * Check if a conversion is supported
     * @param {string} fromFormat - Source format ID
     * @param {string} toFormat - Target format ID
     * @returns {boolean}
     */
    isSupported(fromFormat, toFormat) {
        return this.converters.has(`${fromFormat}-to-${toFormat}`);
    }

    /**
     * Get converter class for a conversion
     * @param {string} fromFormat - Source format ID
     * @param {string} toFormat - Target format ID
     * @returns {Class|undefined} - Converter class or undefined if not supported
     */
    getConverter(fromFormat, toFormat) {
        return this.converters.get(`${fromFormat}-to-${toFormat}`);
    }

    /**
     * Get all supported conversions with metadata
     * @returns {Array<Object>} - Array of conversion objects
     */
    getSupportedConversions() {
        return Array.from(this.converters.keys()).map(key => {
            const [from, to] = key.split('-to-');
            const fromMeta = this.formats.get(from);
            const toMeta = this.formats.get(to);

            return {
                from,
                to,
                fromLabel: fromMeta?.displayName || from.toUpperCase(),
                toLabel: toMeta?.displayName || to.toUpperCase(),
                fromIcon: fromMeta?.icon || '📄',
                toIcon: toMeta?.icon || '📄',
                category: fromMeta?.category || 'other'
            };
        });
    }

    /**
     * Get format metadata
     * @param {string} formatId - Format ID
     * @returns {Object|undefined} - Format metadata or undefined
     */
    getFormat(formatId) {
        return this.formats.get(formatId);
    }

    /**
     * Get all registered formats
     * @returns {Array<Object>} - Array of format objects
     */
    getAllFormats() {
        return Array.from(this.formats.values());
    }

    /**
     * Get all formats that can be converted from a source format
     * @param {string} fromFormat - Source format ID
     * @returns {Array<string>} - Array of target format IDs
     */
    getCompatibleFormats(fromFormat) {
        const compatible = [];

        for (const [key] of this.converters) {
            const [from, to] = key.split('-to-');
            if (from === fromFormat) {
                compatible.push(to);
            }
        }

        return compatible;
    }
}

// Create singleton instance
const registry = new FormatRegistry();

// Register existing formats
registry.registerFormat('pdf', {
    category: 'document',
    displayName: 'PDF Document',
    description: 'Portable Document Format',
    mimeTypes: ['application/pdf'],
    extensions: ['.pdf'],
    maxFileSize: 100 * 1024 * 1024, // 100MB
    icon: '📄'
});

registry.registerFormat('jpeg', {
    category: 'image',
    displayName: 'JPEG Image',
    description: 'Joint Photographic Experts Group',
    mimeTypes: ['image/jpeg', 'image/jpg'],
    extensions: ['.jpg', '.jpeg'],
    maxFileSize: 50 * 1024 * 1024, // 50MB
    icon: '🖼️'
});

// Register existing converters
registry.registerConverter('pdf', 'jpeg', require('../converters/PDFToJPEGConverter'));
registry.registerConverter('jpeg', 'pdf', require('../converters/JPEGToPDFConverter'));

module.exports = registry;
