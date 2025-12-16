const formatRegistry = require('../config/formatRegistry');
const logger = require('../utils/logger');

/**
 * Conversion Dispatcher - Routes conversions to appropriate converter
 * Handles validation and converter instantiation
 */
class ConversionDispatcher {
    /**
     * Dispatch a conversion request to the appropriate converter
     * @param {Object} conversionRequest - Conversion request object
     * @param {string} conversionRequest.fromFormat - Source format ID
     * @param {string} conversionRequest.toFormat - Target format ID
     * @param {string} conversionRequest.inputPath - Path to input file
     * @param {string} conversionRequest.outputPath - Path for output file/directory
     * @param {Object} conversionRequest.options - Conversion options
     * @returns {Promise<Object>} - Conversion result
     */
    async dispatch(conversionRequest) {
        const { fromFormat, toFormat, inputPath, outputPath, options = {} } = conversionRequest;

        // Validate conversion is supported
        if (!formatRegistry.isSupported(fromFormat, toFormat)) {
            const error = `Conversion ${fromFormat} → ${toFormat} is not supported`;
            logger.error({ fromFormat, toFormat }, error);
            throw new Error(error);
        }

        // Get converter class
        const ConverterClass = formatRegistry.getConverter(fromFormat, toFormat);

        if (!ConverterClass) {
            const error = `Converter not found for ${fromFormat} → ${toFormat}`;
            logger.error({ fromFormat, toFormat }, error);
            throw new Error(error);
        }

        // Instantiate converter
        const converter = new ConverterClass();

        logger.info({
            fromFormat,
            toFormat,
            converter: converter.name
        }, 'Dispatching conversion');

        // Execute conversion
        try {
            // Extract progressCallback and originalFilename from options
            const progressCallback = options.progressCallback || (() => { });
            const originalFilename = options.originalFilename || 'output';

            // Different converters have different signatures
            // PDF to JPEG: (inputPath, outputDir, originalFilename, progressCallback)
            // JPEG to PDF: (inputPath, outputPath, progressCallback)
            let result;
            if (fromFormat === 'pdf' && toFormat === 'jpeg') {
                result = await converter.convert(inputPath, outputPath, originalFilename, progressCallback);
            } else {
                result = await converter.convert(inputPath, outputPath, progressCallback);
            }

            logger.info({
                fromFormat,
                toFormat,
                outputPath: result.outputPath
            }, 'Conversion successful');

            return result;
        } catch (error) {
            logger.error({
                fromFormat,
                toFormat,
                error: error.message
            }, 'Conversion failed');

            throw error;
        }
    }

    /**
     * Get information about a conversion
     * @param {string} fromFormat - Source format ID
     * @param {string} toFormat - Target format ID
     * @returns {Object} - Conversion information
     */
    getConversionInfo(fromFormat, toFormat) {
        const fromMeta = formatRegistry.getFormat(fromFormat);
        const toMeta = formatRegistry.getFormat(toFormat);
        const supported = formatRegistry.isSupported(fromFormat, toFormat);

        return {
            supported,
            fromFormat: fromMeta,
            toFormat: toMeta,
            conversionKey: `${fromFormat}-to-${toFormat}`
        };
    }

    /**
     * Validate if a conversion is possible
     * @param {string} fromFormat - Source format ID
     * @param {string} toFormat - Target format ID
     * @returns {{valid: boolean, error: string|null}}
     */
    validateConversion(fromFormat, toFormat) {
        if (!fromFormat || !toFormat) {
            return {
                valid: false,
                error: 'Both source and target formats must be specified'
            };
        }

        if (fromFormat === toFormat) {
            return {
                valid: false,
                error: 'Source and target formats cannot be the same'
            };
        }

        if (!formatRegistry.isSupported(fromFormat, toFormat)) {
            return {
                valid: false,
                error: `Conversion from ${fromFormat} to ${toFormat} is not supported`
            };
        }

        return {
            valid: true,
            error: null
        };
    }
}

// Export singleton instance
module.exports = new ConversionDispatcher();
