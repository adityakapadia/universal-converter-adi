const BaseConverter = require('./BaseConverter');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const sizeOf = require('image-size');

class JPEGToPDFConverter extends BaseConverter {
    constructor() {
        super();
        this.name = 'jpeg-to-pdf';
        this.fromFormat = 'jpeg';
        this.toFormat = 'pdf';
    }

    getSupportedInputTypes() {
        return ['image/jpeg', 'image/jpg'];
    }

    getSupportedOutputTypes() {
        return ['application/pdf'];
    }

    /**
     * Convert JPEG to PDF
     * @param {string|string[]} inputPath - Path to input JPEG or array of paths
     * @param {string} outputPath - Path for output PDF
     * @param {Function} progressCallback - Callback for progress updates
     * @returns {Promise<{outputPath: string, pageCount: number}>}
     */
    async convert(inputPath, outputPath, progressCallback = () => { }) {
        try {
            const inputPaths = Array.isArray(inputPath) ? inputPath : [inputPath];
            const totalImages = inputPaths.length;

            progressCallback({ totalImages, currentImage: 0 });

            // Create PDF document
            const doc = new PDFDocument({ autoFirstPage: false });
            const writeStream = fs.createWriteStream(outputPath);
            doc.pipe(writeStream);

            // Add each image as a page
            for (let i = 0; i < inputPaths.length; i++) {
                const imagePath = inputPaths[i];

                // Get image dimensions
                const dimensions = sizeOf(imagePath);

                // Add page with image dimensions
                doc.addPage({
                    size: [dimensions.width, dimensions.height]
                });

                // Embed image (PDFKit handles JPEG efficiently without re-encoding)
                doc.image(imagePath, 0, 0, {
                    width: dimensions.width,
                    height: dimensions.height
                });

                progressCallback({ totalImages, currentImage: i + 1 });
            }

            // Finalize PDF
            doc.end();

            // Wait for write to complete
            await new Promise((resolve, reject) => {
                writeStream.on('finish', resolve);
                writeStream.on('error', reject);
            });

            return {
                outputPath,
                pageCount: inputPaths.length
            };
        } catch (error) {
            throw new Error(`JPEG to PDF conversion failed: ${error.message}`);
        }
    }
}

module.exports = JPEGToPDFConverter;
