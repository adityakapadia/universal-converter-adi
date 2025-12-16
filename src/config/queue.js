const Queue = require('bull');
const Redis = require('ioredis');
const logger = require('../utils/logger');

const redisConfig = {
    redis: {
        host: process.env.REDIS_URL?.split('://')[1]?.split(':')[0] || 'localhost',
        port: parseInt(process.env.REDIS_URL?.split(':')[2]) || 6379,
        maxRetriesPerRequest: null,
        enableReadyCheck: false
    }
};

// Create conversion queue
const conversionQueue = new Queue('file-conversion', redisConfig);

// Queue event listeners
conversionQueue.on('error', (error) => {
    logger.error({ error }, 'Queue error');
});

conversionQueue.on('waiting', (jobId) => {
    logger.info({ jobId }, 'Job waiting');
});

conversionQueue.on('active', (job) => {
    logger.info({ jobId: job.id }, 'Job started');
});

conversionQueue.on('completed', (job, result) => {
    logger.info({ jobId: job.id, result }, 'Job completed');
});

conversionQueue.on('failed', (job, err) => {
    logger.error({ jobId: job.id, error: err.message }, 'Job failed');
});

module.exports = conversionQueue;
