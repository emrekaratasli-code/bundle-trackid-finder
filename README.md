# Bundle Track ID Finder

Desktop app that finds Apple App Store `trackId` values from bundle IDs.

## Features

- Single lookup by bundle ID
- Batch lookup from Excel file
- Batch lookup from pasted bundle ID list
- Export batch results to Excel

## Run Locally

```bash
npm install
npm start
```

## Build Windows EXE

```bash
npm run build
```

The build output is created in `dist/`.

## Usage

1. Open `Single Search` tab to look up one bundle ID.
2. Open `Batch Search` tab to:
3. Upload an Excel file OR paste bundle IDs line by line.
4. Click `Batch Search`.
5. Click `Export Excel` to save results.
