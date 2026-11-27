
# DropZone

### Temporary File Sharing Platform

DropZone is a lightweight full-stack web application designed to
make file sharing simple, secure, and temporary.

Users will be able to upload files, generate unique sharing links,
and allow recipients to download files without requiring an account.

The platform aims to provide controlled file sharing through
password protection, configurable expiration times, and download limits.

## Project Status

🚧 Under Development

This project is being developed as a hands-on full-stack engineering
project.

## Objectives

- Build a complete frontend-backend architecture.
- Implement secure file upload and download functionality.
- Explore REST API development.
- Understand database design and filesystem storage.
- Implement file access restrictions.
- Develop a responsive user interface.

## Technology Stack

### Frontend
- React
- Vite
- Tailwind CSS

### Backend
- Node.js
- Express.js
- Multer

### Database
- SQLite
- better-sqlite3

### Security
- Cryptographically secure sharing tokens
- Password-protected downloads
- Server-side file validation

## Planned Features

- [ ] Drag-and-drop file uploads
- [ ] File upload progress tracking
- [ ] Unique shareable download links
- [ ] File downloads without registration
- [ ] Password-protected sharing
- [ ] Configurable link expiration
- [ ] Download limits
- [ ] File type and size validation
- [ ] Responsive interface
- [ ] Automatic expired-file cleanup

## Architecture

DropZone follows a separate frontend-backend architecture.

React handles the user interface, while Express provides REST APIs
for file operations and application logic.

SQLite stores file metadata, while the local filesystem stores
the actual uploaded files.

    React Frontend
          |
          | HTTP Requests
          |
    Express Backend
          |
       /     \
      /       \
  SQLite    File Storage
 Metadata   Actual Files

## Project Structure

    DropZone/
    |
    |-- client/
    |   |-- src/
    |   |-- public/
    |   |-- package.json
    |
    |-- server/
    |   |-- server.js
    |   |-- uploads/
    |   |-- database/
    |   |-- .env.example
    |   |-- package.json
    |
    |-- .gitignore
    |-- README.md

## Getting Started

### Prerequisites

- Node.js
- npm
- Git

### 1. Clone the repository

    git clone <YOUR_GITHUB_REPOSITORY_URL>

    cd DropZone

### 2. Setup the backend

    cd server

    npm install

    cp .env.example .env

### 3. Start the backend

    npm run dev

The backend runs on:

    http://localhost:5000

### 4. Setup the frontend

Open another terminal:

    cd DropZone/client

    npm install

    npm run dev

The frontend runs on:

    http://localhost:5173

## Development

The frontend and backend run independently.

Frontend development server:
- Port 5173

Backend development server:
- Port 5000

## Future Improvements

- Cloud-based file storage
- User accounts and authentication
- File sharing analytics
- Improved upload handling
- Deployment and production configuration

## Author

Developed as a full-stack engineering project.
