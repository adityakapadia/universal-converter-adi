# File Converter - PDF ↔ JPEG

A premium web-based file conversion application that converts PDF to JPEG and JPEG to PDF with real-time progress tracking.

![File Converter](https://img.shields.io/badge/Node.js-18+-green.svg)
![License](https://img.shields.io/badge/license-ISC-blue.svg)

## Features

- 📄 **PDF → JPEG**: Convert multi-page PDFs to high-quality JPEG images (ZIP archive)
- 🖼️ **JPEG → PDF**: Convert JPEG images to PDF documents
- ⚡ **Real-time Progress**: WebSocket-powered live conversion updates
- 🎨 **Premium UI**: Dark theme with glassmorphism and smooth animations
- 🔒 **Secure**: File validation, rate limiting, automatic cleanup
- 📦 **Scalable**: Bull queue with Redis for async job processing

## Tech Stack

- **Backend**: Node.js, Express.js
- **Queue**: Bull + Redis
- **Conversion**: Poppler (PDF→JPEG), PDFKit (JPEG→PDF)
- **Real-time**: Socket.io
- **Frontend**: Vanilla JavaScript, Premium CSS

## Prerequisites

- Node.js 18+
- Redis
- Poppler utils

### macOS Installation

```bash
brew install redis poppler
```

## Installation

```bash
# Clone the repository
git clone https://github.com/adityakapadia/file-converter.git
cd file-converter

# Install dependencies
npm install

# Start Redis
brew services start redis

# Run the application
npm run dev
```

The application will be available at `http://localhost:3000`

## Usage

1. Open http://localhost:3000 in your browser
2. Select conversion type (PDF → JPEG or JPEG → PDF)
3. Drag & drop or click to upload your file
4. Watch real-time progress
5. Download the converted file

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/upload` | Upload file and create job |
| `POST` | `/api/convert/:jobId` | Start conversion |
| `GET` | `/api/status/:jobId` | Check job status |
| `GET` | `/api/download/:jobId` | Download converted file |
| `DELETE` | `/api/cleanup/:jobId` | Manual cleanup |
| `GET` | `/api/health` | Health check |

## Configuration

Environment variables (`.env`):

```env
NODE_ENV=development
PORT=3000
REDIS_URL=redis://localhost:6379
UPLOAD_DIR=./tmp/uploads
OUTPUT_DIR=./tmp/outputs
MAX_FILE_SIZE=52428800
MAX_PDF_PAGES=100
CONVERSION_TIMEOUT=300000
CLEANUP_INTERVAL=900000
FRONTEND_URL=http://localhost:3000
```

## Project Structure

```
file-converter/
├── public/               # Frontend files
│   ├── index.html       # Main UI
│   ├── styles.css       # Premium dark theme
│   └── app.js           # Client-side logic
├── src/
│   ├── server.js        # Express API + WebSocket
│   ├── config/
│   │   └── queue.js     # Bull queue configuration
│   ├── converters/
│   │   ├── PDFToJPEGConverter.js
│   │   └── JPEGToPDFConverter.js
│   ├── workers/
│   │   └── conversionWorker.js
│   └── utils/
│       ├── logger.js    # Pino logger
│       └── validation.js # File validation
├── tmp/                 # Temporary storage (auto-created)
├── .env                 # Environment config
└── package.json         # Dependencies
```

## Security Features

- File type validation (MIME + magic bytes)
- File size limits (50MB max)
- Filename sanitization
- Rate limiting (10 requests/min)
- Automatic file cleanup (1-hour TTL)
- CORS protection
- Security headers (Helmet)

## Development

```bash
# Start development server with auto-reload
npm run dev

# Start production server
npm start

# Run worker only
npm run worker
```

## Future Enhancements

- [ ] PNG ↔ PDF support
- [ ] DOCX → PDF conversion
- [ ] Multi-file batch processing
- [ ] User authentication
- [ ] Conversion history dashboard
- [ ] API rate limiting per user

## License

ISC

## Author

**Aditya Kapadia**
- GitHub: [@adityakapadia](https://github.com/adityakapadia)
- Email: adi.d.kapadia@gmail.com

## Acknowledgments

- Built with the technical plan from first principles
- Premium UI design inspired by modern web aesthetics
- Conversion powered by Poppler and PDFKit
