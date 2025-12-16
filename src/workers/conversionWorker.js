require('dotenv').config();
const path = require('path');
const fs = require('fs').promises;
const archiver = require('archiver');
const logger = require('../utils/logger');
const { validateFileType } = require('../utils/validation');
const conversionQueue = require('../config/queue');
const PDFToJPEGConverter = require('../converters/PDFToJPEGConverter');
const JPEGToPDFConverter = require('../converters/JPEGToPDFConverter');

// Initialize converters
const pdfToJpegConverter = new PDFToJPEGConverter();
const jpegToPdfConverter = new JPEGToPDFConverter();

const conversionDispatcher = require('../services/conversionDispatcher');

// Process jobs from the queue
conversionQueue.process(async (job) => {
    const { jobId, conversionType, fromFormat, toFormat, filename, inputPath, outputPath, originalFilename } = job.data;

    // Support both old (conversionType) and new (fromFormat/toFormat) formats
    const sourceFormat = fromFormat || (conversionType === 'pdf-to-jpeg' ? 'pdf' : conversionType === 'jpeg-to-pdf' ? 'jpeg' : null);
    const targetFormat = toFormat || (conversionType === 'pdf-to-jpeg' ? 'jpeg' : conversionType === 'jpeg-to-pdf' ? 'pdf' : null);

    logger.info({ jobId, fromFormat: sourceFormat, toFormat: targetFormat }, 'Processing conversion job');

    try {
        // Ensure output directory exists
        await fs.mkdir(outputPath, { recursive: true });

        // Get Socket.IO instance from the app
        const io = require('../server').io;

        // Progress callback
        const updateProgress = (progress) => {
            const percent = calculateProgress(progress, sourceFormat, targetFormat);
            job.progress(percent);

            if (io) {
                io.to(jobId).emit('progress', {
                    jobId,
                    status: 'processing',
                    percent,
                    message: getProgressMessage(progress, sourceFormat, targetFormat)
                });
            }
        };

        // Construct the actual output file path based on target format
        const baseFilename = path.basename(originalFilename || filename, path.extname(originalFilename || filename));
        let outputFilePath;

        if (targetFormat === 'pdf') {
            outputFilePath = path.join(outputPath, `${baseFilename}.pdf`);
        } else if (targetFormat === 'jpeg') {
            // For PDF to JPEG, output is a directory (multiple files)
            outputFilePath = outputPath;
        } else {
            outputFilePath = path.join(outputPath, `output.${targetFormat}`);
        }

        // Use dispatcher to handle conversion
        let result = await conversionDispatcher.dispatch({
            fromFormat: sourceFormat,
            toFormat: targetFormat,
            inputPath,
            outputPath: outputFilePath,
            options: {
                originalFilename: originalFilename || filename,
                progressCallback: updateProgress
            }
        });

        // For PDF to JPEG, we need to create a ZIP file from the output files
        if (sourceFormat === 'pdf' && targetFormat === 'jpeg' && result.files && result.files.length > 0) {
            const zipPath = path.join(outputPath, 'output.zip');
            await createZipArchive(result.files, zipPath);

            // Add outputPath to result for download endpoint
            result = {
                ...result,
                outputPath: zipPath
            };
        }

        // Emit completion event
        if (io) {
            io.to(jobId).emit('complete', {
                jobId,
                outputUrl: `/api/download/${jobId}`,
                result
            });
        }

        logger.info({ jobId, result }, 'Conversion completed');
        return result;

    } catch (error) {
        logger.error({ jobId, error: error.message }, 'Conversion failed');

        // Emit error event
        const io = require('../server').io;
        if (io) {
            io.to(jobId).emit('error', {
                jobId,
                error: error.message
            });
        }

        throw error;
    }
});

/**
 * Process PDF to JPEG conversion
 */
async function processPDFToJPEG(inputPath, outputDir, originalFilename, progressCallback) {
    // Validate input file
    const validation = await validateFileType(inputPath, ['application/pdf']);
    if (!validation.valid) {
        throw new Error(validation.error);
    }

    // Convert PDF to JPEGs
    const { files, pageCount } = await pdfToJpegConverter.convert(
        inputPath,
        outputDir,
        progressCallback
    );

    // Create ZIP archive
    const zipPath = path.join(outputDir, 'output.zip');
    await createZipArchive(files, zipPath);

    // Generate output filename from original PDF name
    const baseFilename = path.basename(originalFilename, path.extname(originalFilename));
    const outputFilename = `${baseFilename}.zip`;

    return {
        outputPath: zipPath,
        filename: outputFilename,
        pageCount,
        fileCount: files.length
    };
}

/**
 * Process JPEG to PDF conversion
 */
async function processJPEGToPDF(inputPath, outputDir, originalFilename, progressCallback) {
    // Validate input file
    const validation = await validateFileType(inputPath, ['image/jpeg']);
    if (!validation.valid) {
        throw new Error(validation.error);
    }

    // Convert JPEG to PDF
    const pdfPath = path.join(outputDir, 'output.pdf');
    const result = await jpegToPdfConverter.convert(
        inputPath,
        pdfPath,
        progressCallback
    );

    // Generate output filename - remove extension and add .pdf
    const baseFilename = path.basename(originalFilename, path.extname(originalFilename));
    const outputFilename = `${baseFilename}.pdf`;

    return {
        outputPath: pdfPath,
        filename: outputFilename,
        pageCount: result.pageCount
    };
}

/**
 * Create ZIP archive from files
 */
async function createZipArchive(files, outputPath) {
    return new Promise((resolve, reject) => {
        const output = require('fs').createWriteStream(outputPath);
        const archive = archiver('zip', { zlib: { level: 9 } });

        output.on('close', () => {
            logger.info({ size: archive.pointer() }, 'ZIP archive created');
            resolve();
        });

        archive.on('error', (err) => {
            reject(err);
        });

        archive.pipe(output);

        // Add files to archive
        files.forEach((file, index) => {
            const filename = `page-${String(index + 1).padStart(3, '0')}.jpg`;
            archive.file(file, { name: filename });
        });

        archive.finalize();
    });
}

/**
 * Calculate progress percentage
 */
function calculateProgress(progress, conversionType) {
    if (conversionType === 'pdf-to-jpeg') {
        if (progress.totalPages && progress.currentPage !== undefined) {
            return Math.round((progress.currentPage / progress.totalPages) * 100);
        }
    } else if (conversionType === 'jpeg-to-pdf') {
        if (progress.totalImages && progress.currentImage !== undefined) {
            return Math.round((progress.currentImage / progress.totalImages) * 100);
        }
    }
    return 0;
}

/**
 * Get human-readable progress message
 */
function getProgressMessage(progress, conversionType) {
    if (conversionType === 'pdf-to-jpeg') {
        if (progress.totalPages) {
            return `Processing page ${progress.currentPage} of ${progress.totalPages}...`;
        }
        return 'Converting PDF to images...';
    } else if (conversionType === 'jpeg-to-pdf') {
        if (progress.totalImages) {
            return `Adding image ${progress.currentImage} of ${progress.totalImages}...`;
        }
        return 'Creating PDF...';
    }
    return 'Processing...';
}

logger.info('Conversion worker started');

// Graceful shutdown
process.on('SIGTERM', async () => {
    logger.info('Worker shutting down...');
    await conversionQueue.close();
    process.exit(0);
});

module.exports = conversionQueue;
