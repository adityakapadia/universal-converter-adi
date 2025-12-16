// Global state
let supportedConversions = [];
let availableFormats = [];
let selectedFile = null;
let currentJobId = null;
let socket = null;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    initializeSocketIO();
    setupEventListeners();
    loadSupportedConversions();
    loadHistory();
});

// Socket.IO initialization
function initializeSocketIO() {
    socket = io();

    socket.on('connect', () => {
        console.log('Connected to server');
    });

    socket.on('disconnect', () => {
        console.log('Disconnected from server');
    });

    socket.on('progress', (data) => {
        updateProgress(data.percent, data.message);
    });

    socket.on('complete', (data) => {
        showSuccess(data.result);
    });

    socket.on('error', (data) => {
        showError(data.error);
    });
}

// Load supported conversions from API
async function loadSupportedConversions() {
    try {
        const response = await fetch('/api/conversions');
        const data = await response.json();

        supportedConversions = data.conversions;
        availableFormats = data.formats;

        populateFormatSelectors();

        console.log(`✓ Loaded ${data.count} supported conversions`);
    } catch (error) {
        console.error('Failed to load conversions:', error);
        showError('Failed to load available conversions. Please refresh the page.');
    }
}

// Populate format dropdowns
function populateFormatSelectors() {
    const fromSelect = document.getElementById('fromFormat');
    const toSelect = document.getElementById('toFormat');

    // Get unique source formats
    const fromFormats = [...new Set(supportedConversions.map(c => c.from))];

    // Populate "from" dropdown
    fromSelect.innerHTML = '<option value="">Select format...</option>';
    fromFormats.forEach(format => {
        const conv = supportedConversions.find(c => c.from === format);
        const option = document.createElement('option');
        option.value = format;
        option.textContent = `${conv.fromIcon} ${conv.fromLabel}`;
        fromSelect.appendChild(option);
    });

    // Add change handler
    fromSelect.addEventListener('change', onFromFormatChange);
}

// Handle source format change
function onFromFormatChange() {
    const fromFormat = document.getElementById('fromFormat').value;
    const toSelect = document.getElementById('toFormat');

    if (!fromFormat) {
        toSelect.innerHTML = '<option value="">Select source format first</option>';
        toSelect.disabled = true;
        return;
    }

    // Get compatible target formats
    const compatibleConversions = supportedConversions.filter(c => c.from === fromFormat);

    // Populate "to" dropdown
    toSelect.innerHTML = '<option value="">Select target format...</option>';
    compatibleConversions.forEach(conv => {
        const option = document.createElement('option');
        option.value = conv.to;
        option.textContent = `${conv.toIcon} ${conv.toLabel}`;
        toSelect.appendChild(option);
    });

    toSelect.disabled = false;

    // Auto-select if only one option
    if (compatibleConversions.length === 1) {
        toSelect.value = compatibleConversions[0].to;
    }

    // Update file input accept attribute
    updateFileInputAccept(fromFormat);
}

// Update file input accept attribute based on format
function updateFileInputAccept(format) {
    const fileInput = document.getElementById('fileInput');
    const formatMeta = availableFormats.find(f => f.id === format);

    if (formatMeta && formatMeta.extensions) {
        fileInput.accept = formatMeta.extensions.join(',');
    }
}

// Event listeners
function setupEventListeners() {
    const uploadZone = document.getElementById('uploadZone');
    const fileInput = document.getElementById('fileInput');

    // Click to upload
    uploadZone.addEventListener('click', () => {
        fileInput.click();
    });

    // File selection
    fileInput.addEventListener('change', (e) => {
        handleFileSelect(e.target.files[0]);
    });

    // Drag and drop
    uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadZone.classList.add('dragover');
    });

    uploadZone.addEventListener('dragleave', () => {
        uploadZone.classList.remove('dragover');
    });

    uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.classList.remove('dragover');
        handleFileSelect(e.dataTransfer.files[0]);
    });
}

// File selection handler
function handleFileSelect(file) {
    if (!file) return;

    const fromFormat = document.getElementById('fromFormat').value;

    if (!fromFormat) {
        alert('Please select a source format first');
        return;
    }

    // Validate file type against selected format
    const formatMeta = availableFormats.find(f => f.id === fromFormat);
    if (formatMeta && formatMeta.mimeTypes) {
        if (!formatMeta.mimeTypes.includes(file.type)) {
            alert(`Please select a valid ${formatMeta.displayName} file`);
            return;
        }
    }

    // Validate file size
    const maxSize = formatMeta?.maxFileSize || (50 * 1024 * 1024);
    if (file.size > maxSize) {
        const maxSizeMB = Math.round(maxSize / (1024 * 1024));
        alert(`File size must be less than ${maxSizeMB}MB`);
        return;
    }

    selectedFile = file;
    showFileInfo(file);
}

// Show file info
function showFileInfo(file) {
    document.getElementById('uploadZone').style.display = 'none';
    document.getElementById('fileInfo').style.display = 'flex';
    document.getElementById('fileName').textContent = file.name;
    document.getElementById('fileSize').textContent = formatFileSize(file.size);
    document.getElementById('convertBtn').disabled = false;
}

// Clear file
function clearFile() {
    selectedFile = null;
    document.getElementById('uploadZone').style.display = 'block';
    document.getElementById('fileInfo').style.display = 'none';
    document.getElementById('fileInput').value = '';
    document.getElementById('convertBtn').disabled = true;
}

// Start conversion
async function startConversion() {
    if (!selectedFile) return;

    const fromFormat = document.getElementById('fromFormat').value;
    const toFormat = document.getElementById('toFormat').value;

    if (!fromFormat || !toFormat) {
        alert('Please select both source and target formats');
        return;
    }

    try {
        // Show processing section
        document.getElementById('uploadSection').style.display = 'none';
        document.getElementById('processingSection').style.display = 'block';

        // Upload file
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('fromFormat', fromFormat);
        formData.append('toFormat', toFormat);

        const uploadResponse = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });

        if (!uploadResponse.ok) {
            const error = await uploadResponse.json();
            throw new Error(error.error || 'Upload failed');
        }

        const uploadData = await uploadResponse.json();
        currentJobId = uploadData.jobId;

        // Join socket room
        socket.emit('join', currentJobId);

        // Start conversion
        const convertResponse = await fetch(`/api/convert/${currentJobId}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                fromFormat,
                toFormat,
                filename: uploadData.filename,
                originalFilename: uploadData.originalFilename
            })
        });

        if (!convertResponse.ok) {
            const error = await convertResponse.json();
            throw new Error(error.error || 'Conversion failed');
        }

        // Poll for status (fallback if WebSocket fails)
        pollStatus();

    } catch (error) {
        console.error('Conversion error:', error);
        showError(error.message);
    }
}

// Poll job status
async function pollStatus() {
    if (!currentJobId) return;

    try {
        const response = await fetch(`/api/status/${currentJobId}`);
        const data = await response.json();

        if (data.status === 'completed') {
            showSuccess(data.result);
        } else if (data.status === 'failed') {
            showError(data.error || 'Conversion failed');
        } else if (data.status === 'active' || data.status === 'waiting') {
            updateProgress(data.progress || 0, 'Processing...');
            setTimeout(pollStatus, 1000);
        }
    } catch (error) {
        console.error('Status poll error:', error);
        setTimeout(pollStatus, 2000);
    }
}

// Update progress
function updateProgress(percent, message) {
    document.getElementById('progressFill').style.width = `${percent}%`;
    document.getElementById('progressText').textContent = `${percent}%`;
    document.getElementById('processingMessage').textContent = message || 'Processing...';
}

// Show success
function showSuccess(result) {
    document.getElementById('processingSection').style.display = 'none';
    document.getElementById('successSection').style.display = 'block';

    const fromFormat = document.getElementById('fromFormat').value;
    const toFormat = document.getElementById('toFormat').value;
    const fromConv = supportedConversions.find(c => c.from === fromFormat && c.to === toFormat);

    let message = 'Successfully converted your file';
    if (result.pageCount) {
        message = `Successfully converted ${result.pageCount} page${result.pageCount > 1 ? 's' : ''}`;
    }
    if (fromConv) {
        message += ` from ${fromConv.fromLabel} to ${fromConv.toLabel}`;
    }

    document.getElementById('successMessage').textContent = message;

    // Save to history
    saveToHistory({
        jobId: currentJobId,
        filename: selectedFile.name,
        fromFormat,
        toFormat,
        timestamp: new Date().toISOString(),
        result
    });
}

// Show error
function showError(message) {
    document.getElementById('processingSection').style.display = 'none';
    document.getElementById('uploadSection').style.display = 'none';
    document.getElementById('errorSection').style.display = 'block';
    document.getElementById('errorMessage').textContent = message || 'Something went wrong. Please try again.';
}

// Download file
function downloadFile() {
    if (!currentJobId) return;

    window.location.href = `/api/download/${currentJobId}`;

    // Show convert another after download
    setTimeout(() => {
        convertAnother();
    }, 1000);
}

// Convert another file
function convertAnother() {
    document.getElementById('processingSection').style.display = 'none';
    document.getElementById('successSection').style.display = 'none';
    document.getElementById('errorSection').style.display = 'none';
    document.getElementById('uploadSection').style.display = 'block';

    clearFile();
    currentJobId = null;
}

// History management
function saveToHistory(job) {
    const history = getHistory();
    history.unshift(job);

    // Keep only last 10
    if (history.length > 10) {
        history.splice(10);
    }

    localStorage.setItem('conversionHistory', JSON.stringify(history));
}

function getHistory() {
    const history = localStorage.getItem('conversionHistory');
    return history ? JSON.parse(history) : [];
}

function loadHistory() {
    // Load history on page load if needed
    const history = getHistory();
    console.log('Conversion history:', history);
}

function showHistory() {
    const history = getHistory();

    if (history.length === 0) {
        alert('No conversion history yet');
        return;
    }

    let message = 'Recent Conversions:\n\n';
    history.forEach((job, index) => {
        const date = new Date(job.timestamp).toLocaleString();
        message += `${index + 1}. ${job.filename} (${job.conversionType}) - ${date}\n`;
    });

    alert(message);
}

// Utility functions
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}
