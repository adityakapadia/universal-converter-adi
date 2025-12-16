require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const multer = require('multer');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs').promises;
const logger = require('./utils/logger');
const { validateFileSize, sanitizeFilename } = require('./utils/validation');
const conversionQueue = require('./config/queue');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: process.env.FRONTEND_URL || 'http://localhost:3000',
        methods: ['GET', 'POST']
    }
});

const PORT = process.env.PORT || 3000;
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE) || 52428800; // 50MB

// Middleware
app.use(helmet({
    contentSecurityPolicy: false // Allow inline scripts for simplicity in MVP
}));
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Rate limiting
const limiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 10, // 10 requests per minute
    message: 'Too many requests, please try again later.'
});
app.use('/api/', limiter);

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        const jobId = req.body.jobId || uuidv4();
        const uploadPath = path.join(process.env.UPLOAD_DIR, jobId);
        await fs.mkdir(uploadPath, { recursive: true });
        req.jobId = jobId;
        cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
        const sanitized = sanitizeFilename(file.originalname);
        cb(null, sanitized);
    }
});

const upload = multer({
    storage,
    limits: {
        fileSize: MAX_FILE_SIZE
    },
    fileFilter: (req, file, cb) => {
        const allowedMimes = ['application/pdf', 'image/jpeg', 'image/jpg'];
        if (allowedMimes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only PDF and JPEG files are allowed.'));
        }
    }
});

// WebSocket connection handling
io.on('connection', (socket) => {
    logger.info({ socketId: socket.id }, 'Client connected');

    socket.on('join', (jobId) => {
        socket.join(jobId);
        logger.info({ socketId: socket.id, jobId }, 'Client joined job room');
    });

    socket.on('disconnect', () => {
        logger.info({ socketId: socket.id }, 'Client disconnected');
    });
});

// Make io available to routes
app.set('io', io);

// Routes

const formatRegistry = require('./config/formatRegistry');

// Health check
app.get('/api/health', async (req, res) => {
    try {
        const queueHealth = await conversionQueue.getJobCounts();
        res.json({
            status: 'ok',
            queue: queueHealth,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        logger.error({ error }, 'Health check failed');
        res.status(500).json({ status: 'error', message: 'Service unavailable' });
    }
});

// Get supported conversions
app.get('/api/conversions', (req, res) => {
    try {
        const conversions = formatRegistry.getSupportedConversions();
        const formats = formatRegistry.getAllFormats();

        res.json({
            conversions,
            formats,
            count: conversions.length
        });
    } catch (error) {
        logger.error({ error }, 'Failed to get conversions');
        res.status(500).json({ error: 'Failed to retrieve conversions' });
    }
});

// Upload file and create job
app.post('/api/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const { fromFormat, toFormat } = req.body;

        // Validate formats if provided
        if (fromFormat && toFormat) {
            if (!formatRegistry.isSupported(fromFormat, toFormat)) {
                return res.status(400).json({
                    error: 'Unsupported conversion',
                    message: `Cannot convert ${fromFormat} to ${toFormat}`
                });
            }
        }

        const jobId = req.jobId;
        const sanitizedFilename = req.file.filename;

        logger.info({
            jobId,
            originalFilename: req.file.originalname,
            sanitizedFilename,
            fromFormat,
            toFormat,
            size: req.file.size
        }, 'File uploaded');

        res.json({
            jobId,
            filename: sanitizedFilename,
            originalFilename: req.file.originalname,
            fromFormat,
            toFormat,
            size: req.file.size,
            status: 'uploaded'
        });
    } catch (error) {
        logger.error({ error }, 'Upload failed');
        res.status(500).json({ error: 'Upload failed', message: error.message });
    }
});

// Start conversion
app.post('/api/convert/:jobId', async (req, res) => {
    try {
        const { jobId } = req.params;
        const { conversionType, fromFormat, toFormat, filename, originalFilename } = req.body;

        // Add job to queue
        const job = await conversionQueue.add({
            jobId,
            conversionType,
            fromFormat,
            toFormat,
            filename,
            originalFilename,
            inputPath: path.join(process.env.UPLOAD_DIR, jobId, filename),
            outputPath: path.join(process.env.OUTPUT_DIR, jobId)
        }, {
            jobId,
            timeout: parseInt(process.env.CONVERSION_TIMEOUT) || 300000,
            attempts: 3,
            backoff: {
                type: 'exponential',
                delay: 2000
            }
        });

        logger.info({ jobId, conversionType }, 'Conversion job queued');

        res.json({
            jobId,
            status: 'queued'
        });
    } catch (error) {
        logger.error({ error, jobId: req.params.jobId }, 'Failed to queue conversion');
        res.status(500).json({ error: 'Failed to start conversion', message: error.message });
    }
});

// Get job status
app.get('/api/status/:jobId', async (req, res) => {
    try {
        const { jobId } = req.params;
        const job = await conversionQueue.getJob(jobId);

        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        const state = await job.getState();
        const progress = job.progress();
        const failedReason = job.failedReason;

        let response = {
            jobId,
            status: state,
            progress
        };

        if (state === 'completed') {
            response.outputUrl = `/api/download/${jobId}`;
            response.result = job.returnvalue;
        }

        if (state === 'failed') {
            response.error = failedReason;
        }

        res.json(response);
    } catch (error) {
        logger.error({ error, jobId: req.params.jobId }, 'Failed to get job status');
        res.status(500).json({ error: 'Failed to get status', message: error.message });
    }
});

// Download converted file
app.get('/api/download/:jobId', async (req, res) => {
    try {
        const { jobId } = req.params;
        const job = await conversionQueue.getJob(jobId);

        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        const state = await job.getState();
        if (state !== 'completed') {
            return res.status(400).json({ error: 'Conversion not completed' });
        }

        const result = job.returnvalue;
        const filePath = result.outputPath;

        // Check if file exists
        try {
            await fs.access(filePath);
        } catch {
            return res.status(404).json({ error: 'File not found or expired' });
        }

        res.download(filePath, result.filename, async (err) => {
            if (err) {
                logger.error({ error: err, jobId }, 'Download failed');
            } else {
                logger.info({ jobId }, 'File downloaded');
                // Mark job for cleanup (reduce TTL)
                await job.update({ ...job.data, downloaded: true });
            }
        });
    } catch (error) {
        logger.error({ error, jobId: req.params.jobId }, 'Download failed');
        res.status(500).json({ error: 'Download failed', message: error.message });
    }
});

// Manual cleanup
app.delete('/api/cleanup/:jobId', async (req, res) => {
    try {
        const { jobId } = req.params;

        // Delete files
        const uploadPath = path.join(process.env.UPLOAD_DIR, jobId);
        const outputPath = path.join(process.env.OUTPUT_DIR, jobId);

        await fs.rm(uploadPath, { recursive: true, force: true });
        await fs.rm(outputPath, { recursive: true, force: true });

        // Remove job from queue
        const job = await conversionQueue.getJob(jobId);
        if (job) {
            await job.remove();
        }

        logger.info({ jobId }, 'Manual cleanup completed');
        res.json({ success: true, message: 'Files deleted' });
    } catch (error) {
        logger.error({ error, jobId: req.params.jobId }, 'Cleanup failed');
        res.status(500).json({ error: 'Cleanup failed', message: error.message });
    }
});

// Error handling middleware
app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                error: 'File too large',
                message: `Maximum file size is ${MAX_FILE_SIZE / 1024 / 1024}MB`
            });
        }
    }

    logger.error({ error }, 'Unhandled error');
    res.status(500).json({
        error: 'Internal server error',
        message: error.message
    });
});

// Start server
server.listen(PORT, () => {
    logger.info({ port: PORT }, 'Server started');
    console.log(`\n🚀 File Converter running at http://localhost:${PORT}\n`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
    logger.info('SIGTERM received, shutting down gracefully');
    server.close(() => {
        logger.info('Server closed');
        process.exit(0);
    });
});

module.exports = { app, server, io };
