const BaseConverter = require('./BaseConverter');
const { exec } = require('child_process');
const { promisify } = require('util');
const path = require('path');
const fs = require('fs').promises;

const execAsync = promisify(exec);

class PDFToJPEGConverter extends BaseConverter {
    constructor() {
        super();
        this.name = 'pdf-to-jpeg';
        this.fromFormat = 'pdf';
        this.toFormat = 'jpeg';
    }

    getSupportedInputTypes() {
        return ['application/pdf'];
    }

    getSupportedOutputTypes() {
        return ['image/jpeg'];
    }

    /**
     * Convert PDF to JPEG images
     * @param {string} inputPath - Path to input PDF
     * @param {string} outputDir - Directory for output JPEGs
     * @param {string} originalFilename - Original filename for output naming
     * @param {Function} progressCallback - Callback for progress updates
     * @returns {Promise<{files: string[], pageCount: number}>}
     */
    async convert(inputPath, outputDir, originalFilename, progressCallback = () => { }) {
        try {
            // Ensure output directory exists
            await fs.mkdir(outputDir, { recursive: true });

            // Check if poppler is available
            const hasPoppler = await this.checkPoppler();

            if (hasPoppler) {
                return await this.convertWithPoppler(inputPath, outputDir, originalFilename, progressCallback);
            } else {
                throw new Error('Poppler not installed. Please install with: brew install poppler');
            }
        } catch (error) {
            throw new Error(`PDF to JPEG conversion failed: ${error.message}`);
        }
    }

    /**
     * Check if Poppler is installed
     */
    async checkPoppler() {
        try {
            await execAsync('which pdftoppm');
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Convert using Poppler's pdftoppm
     */
    async convertWithPoppler(inputPath, outputDir, originalFilename, progressCallback) {
        // First, get page count
        const pageCount = await this.getPageCount(inputPath);
        progressCallback({ totalPages: pageCount, currentPage: 0 });

        // Convert all pages
        const outputPrefix = path.join(outputDir, 'page');
        const command = `pdftoppm -jpeg -r 150 "${inputPath}" "${outputPrefix}"`;

        await execAsync(command, {
            maxBuffer: 50 * 1024 * 1024 // 50MB buffer
        });

        // Get list of generated files
        const files = await fs.readdir(outputDir);
        const jpegFiles = files
            .filter(f => f.endsWith('.jpg'))
            .sort()
            .map(f => path.join(outputDir, f));

        progressCallback({ totalPages: pageCount, currentPage: pageCount });

        // Generate output filename from original PDF name
        const baseFilename = path.basename(originalFilename, path.extname(originalFilename));
        const outputFilename = `${baseFilename}.zip`;

        return {
            files: jpegFiles,
            pageCount: jpegFiles.length,
            filename: outputFilename
        };
    }

    /**
     * Get PDF page count using pdfinfo
     */
    async getPageCount(inputPath) {
        try {
            const { stdout } = await execAsync(`pdfinfo "${inputPath}" | grep Pages`);
            const match = stdout.match(/Pages:\s+(\d+)/);
            return match ? parseInt(match[1]) : 1;
        } catch {
            // Fallback: assume 1 page if pdfinfo fails
            return 1;
        }
    }
}

module.exports = PDFToJPEGConverter;
