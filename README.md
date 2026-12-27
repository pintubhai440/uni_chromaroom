# ChromaRoom Studio — Smart Wall Paint Visualizer

**ChromaRoom Studio** is a full-stack web application for visualizing interior wall paint shades, finishes, and decorative patterns on real room photos and inside an interactive 3D lighting sandbox. Built with **React 19, TypeScript, Tailwind CSS v4, HTML5 Canvas, Three.js, Node.js/Express, and MongoDB (Mongoose)**, it preserves natural wall shadows and plaster textures using a **CIE L\*a\*b\*** perceptual rendering engine and includes live Indian Rupee (₹) paint quantity & labor estimation with PDF specification exports.

---

## Table of Contents

1. [Key Features](#key-features)
2. [Tech Stack](#tech-stack)
3. [Complete User Guide](#complete-user-guide)
   - [1. 2D Paint Studio](#1-2d-paint-studio)
   - [2. 3D Lighting & Finish Sandbox](#2-3d-lighting--finish-sandbox)
   - [3. Side-by-Side Compare (Up to 4 Variants)](#3-side-by-side-compare-up-to-4-variants)
   - [4. Saved Designs & Public Share Links](#4-saved-designs--public-share-links)
   - [5. ₹ Cost Estimator & Painter PDF Report](#5--cost-estimator--painter-pdf-report)
   - [6. Account Sign-In & Admin Console](#6-account-sign-in--admin-console)
4. [Project Structure](#project-structure)
5. [Local Installation & Setup](#local-installation--setup)
6. [Environment Variables](#environment-variables)
7. [MongoDB Atlas Setup](#mongodb-atlas-setup)
8. [Deploying to Vercel](#deploying-to-vercel)
9. [REST API Reference](#rest-api-reference)
10. [Visual Accuracy & Privacy Notice](#visual-accuracy--privacy-notice)

---

## Key Features

- **Perceptual CIE L\*a\*b\* Paint Engine**: Preserves authentic wall shadows, corner gradients, and surface grain while supporting **dark-to-light** repainting (e.g., painting alabaster or pastel shades over charcoal walls).
- **Precision Wall Masking Tools**:
  - **Edge-Aware Magic Wand** (LAB color similarity `ΔE` + Sobel edge detection barrier)
  - **Polygon Selector** for crisp architectural corners and wall edges
  - **Brush & Eraser** with adjustable radius and mask **Feathering**
  - **Undo / Redo** history stack
- **Dual-Tone Multi-Zone Painting**: Create multiple wall zones (e.g., *Main Wall* + *Accent Wall*) with independent colors, finishes, and patterns in the same room.
- **60 Curated Paint Shades & 6 Wall Patterns**: Categorized across *Neutrals*, *Blues*, *Greens*, *Warm Earth*, and *Deep Accents* (with Hex, RGB, LRV%, and ₹/Litre pricing), plus *Solid*, *Vertical Stripes*, *Herringbone*, *Venetian Limewash*, *Terrazzo Fleck*, and *Woven Linen*.
- **5 Physical Paint Finishes**: *Matte*, *Eggshell*, *Satin*, *Semi-Gloss*, and *High-Gloss* simulated in both 2D Canvas and 3D PBR materials.
- **Interactive 3D Lighting Sandbox (Three.js)**: Orbit an architectural room, click walls directly to repaint, switch finishes, and test shades under **Natural Daylight (5500K)**, **Warm Evening (2700K)**, and **Cool Studio LED (4000K)**.
- **Before / After Split Slider & 4-Way Compare**: Drag the live comparison divider or capture up to 4 room variations side-by-side.
- **Live ₹ Cost Estimator & Painter PDF Report**: Calculate paint litres needed, material cost, and labor estimate in INR, and download a structured PDF spec sheet (`jsPDF`) for contractors.
- **EXIF Metadata Stripping & Secure Uploads**: Server-side magic-byte validation (`JPG`/`PNG`) removes GPS/EXIF/text metadata before storing images.
- **Admin Console & KPIs**: Manage paint shades and patterns, inspect recent platform activity, view top-used shades, and track registered users.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Lucide Icons |
| **2D Rendering** | HTML5 Canvas API, LUT-accelerated sRGB ↔ CIE L\*a\*b\*, Sobel edge barrier |
| **3D Engine** | Three.js (`MeshPhysicalMaterial`, `OrbitControls`, `RoomEnvironment` PMREM) |
| **PDF Export** | `jsPDF` (client-side specification report generation) |
| **Backend** | Node.js, Express (`server/app.ts` & `server.ts`) |
| **Database** | MongoDB + Mongoose (with automatic local JSON store fallback) |
| **Auth & Security** | `crypto.scryptSync` password hashing, HMAC-SHA256 JWT Bearer auth, rate limiting |
| **Hosting** | Vercel Serverless (`/api/index.ts` + `vercel.json`) or Node server |

---

## Complete User Guide

### 1. 2D Paint Studio

Open the **2D Studio** tab (default home screen) to visualize paint on real rooms:

1. **Choose a Room Photo**:
   - Click **Upload Room Photo** to upload a JPG or PNG image of your room (up to ~12 MB; location/EXIF metadata is stripped automatically).
   - Or pick one of the **4 built-in sample rooms**:
     - *Sunlit Living Room* (smooth plaster & daylight)
     - *Charcoal Feature Bedroom* (ideal for testing dark-to-light repainting)
     - *Textured Plaster Dining* (limewash texture & overhead light)
     - *Corner Study Nook* (dual-tone two-wall test)
2. **Select the Wall Area**:
   - **Magic Wand**: Click directly on any wall to flood-select it while respecting edges like door frames, curtains, and furniture. Adjust tolerance if needed.
   - **Polygon Tool**: Click around wall corners to outline a clean geometric wall region, then close the polygon.
   - **Brush / Eraser**: Manually paint over missed areas or erase paint from windows, switchboards, and decor.
   - Use **Feathering**, **Undo**, **Redo**, or **Clear Mask** to refine the selection.
3. **Add Zones (Dual-Tone Support)**:
   - Use the **Zones** panel to paint one wall in a primary neutral and add a second **Accent Zone** for a feature wall.
4. **Pick Shade, Finish & Pattern**:
   - Filter the **60 curated shades** by family (*Neutrals*, *Blues*, *Greens*, *Warm Earth*, *Deep Accents*) or search by shade name/code (e.g., `CR-101`, `Sage`).
   - Select a **Finish** (*Matte*, *Eggshell*, *Satin*, *Semi-Gloss*, *High-Gloss*) and adjust **Opacity**.
   - Optionally apply a procedural **Wall Pattern** (*Solid*, *Vertical Stripes*, *Herringbone*, *Venetian Limewash*, *Terrazzo Fleck*, *Woven Linen*) and adjust pattern scale.
5. **Inspect Before & After**:
   - Toggle the **Before / After** split slider on the canvas and drag left or right to compare the original wall with your new color.
6. **Save, Compare, or Export**:
   - **Add to Compare**: Sends the current rendered look to the **Compare** tab (up to 4 looks).
   - **Save Design**: Saves your room configuration and generates a public share link (requires sign-in).
   - **Download PNG / Export Painter PDF**: Download the painted image or a full contractor specification sheet.

---

### 2. 3D Lighting & Finish Sandbox

Switch to **3D Sandbox** from the top navigation bar to test how colors behave in three-dimensional light:

1. **Select a Surface**: Click directly on the **Feature Wall**, **Window Wall**, **Alcove Wall**, or **Ceiling** inside the 3D room (or choose it from the bottom control dock).
2. **Apply Shades & Finishes**:
   - Under **Shade & Finish**, pick any paint shade and switch between *Matte*, *Eggshell*, *Satin*, *Semi-Gloss*, and *High-Gloss* to observe specular reflections and surface roughness in real time.
3. **Switch Lighting Modes**:
   - Open the **Room Lighting** tab in the bottom dock and compare:
     - **Natural Daylight (5500K)** — crisp morning sunlight through the window
     - **Warm Evening (2700K)** — warm indoor brass floor lamp ambiance
     - **Cool Studio LED (4000K)** — balanced neutral overhead illumination
4. **Camera & Snapshot**:
   - Drag to orbit, scroll to zoom, or select preset views (**Full Room**, **Feature Wall**, **Corner Angle**) under **Camera Views**.
   - Click **Capture 3D View** in the top-right corner to download a high-resolution PNG snapshot.

---

### 3. Side-by-Side Compare (Up to 4 Variants)

1. From **2D Studio**, test a shade and click **Add to Compare**.
2. Repeat with up to 4 different color or pattern combinations.
3. Open the **Compare** tab to view all saved snapshots in a synchronized multi-column grid with shade swatches, finish details, and estimated cost side-by-side.

---

### 4. Saved Designs & Public Share Links

1. Sign in via the top-right **Sign In** button.
2. Open **Saved Designs** to browse your personal saved rooms alongside curated **Studio Showcase** projects.
3. From any saved card, you can:
   - **Load in Studio** to continue editing
   - **Copy Share Link** (`?share=<token>`) so clients, family members, or contractors can preview the before/after design without needing an account
   - **Export Painter PDF**
   - **Delete** your saved project

---

### 5. ₹ Cost Estimator & Painter PDF Report

Inside **2D Studio**, expand the **Cost Estimator** section:

1. Enter **Wall Width (ft)**, **Wall Height (ft)**, and **Door / Window Deduction (sq. ft.)**.
2. Choose **Number of Coats** (1, 2, or 3).
3. ChromaRoom automatically computes:
   - **Net Paintable Area (sq. ft.)**
   - **Estimated Paint Required (Litres)** based on standard 110 sq. ft./Litre per coat coverage
   - **Estimated Paint Cost (₹)** using each selected shade's ₹/Litre rate
   - **Estimated Labor Cost (₹)** & **Total Estimate (₹)**
4. Click **Export Painter PDF** to generate a downloadable PDF containing the room preview, shade codes, hex values, finish specs, wall dimensions, and INR cost breakdown.

---

### 6. Account Sign-In & Admin Console

- **Member Accounts**: Click **Sign In** → **Create Account** to register, save projects, generate share links, and star favorite shades.
- **Admin Setup**:
  - Click **Sign In** → **Admin Setup**.
  - On first launch (when no admin exists) or when `ADMIN_PASSCODE` is configured in environment variables, you can claim or promote an account to **Admin**.
- **Admin Console** (visible in the top bar for signed-in admins):
  - **KPI Overview**: Registered users, saved designs, uploaded room photos, active shades, top selected shades, and live platform activity log.
  - **Shades**: Add new paint shades (Name, Code, Hex, Family, ₹/Litre, Tags, Finishes) or remove shades.
  - **Patterns**: Add or remove decorative wall patterns.
  - **Users**: View registered member accounts and roles.

---

## Project Structure

```text
├── api/
│   └── index.ts              # Vercel serverless function entry point (/api/*)
├── server/
│   ├── app.ts                # Express API application & all REST endpoints
│   ├── auth.ts               # scrypt password hashing, JWT auth, rate limiter, EXIF stripper
│   └── db.ts                 # Mongoose schemas, 60-shade seed catalog, JSON fallback store
├── server.ts                 # Local Node/Vite dev & production server entry point
├── src/
│   ├── assets/images/        # Built-in sample room photography
│   ├── components/
│   │   ├── PaintStudio.tsx   # 2D Canvas studio, masking tools, zones, ₹ cost estimator
│   │   ├── Sandbox3D.tsx     # Three.js interactive 3D room & lighting simulator
│   │   ├── CompareView.tsx   # Up-to-4 variant comparison grid
│   │   ├── SavedProjectsView.tsx
│   │   ├── SharedProjectView.tsx
│   │   ├── HowToUseView.tsx
│   │   ├── AdminDashboard.tsx
│   │   └── AuthModal.tsx
│   ├── data/sampleRooms.ts   # Sample room presets & default wall dimensions
│   ├── engine/
│   │   ├── paintEngine.ts    # CIE L*a*b* paint engine, finishes, procedural patterns, magic wand
│   │   └── pdfReport.ts      # jsPDF contractor report generator
│   ├── utils/http.ts         # Safe JSON response parser
│   ├── App.tsx               # Top navigation & route state
│   ├── index.css             # Tailwind CSS v4 styles
│   └── types.ts              # Shared TypeScript interfaces
├── .env.example              # Environment variable template
├── vercel.json               # Vercel build & SPA/API routing rules
├── vite.config.ts            # Vite bundler & asset copy plugin
└── package.json
```

---

## Local Installation & Setup

**Prerequisites:** Node.js `18+` and npm (or Bun).

1. **Clone the repository**:
   ```bash
   git clone <your-repo-url>
   cd <your-repo-folder>
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Create `.env` from `.env.example`**:
   ```bash
   cp .env.example .env
   ```
   Fill in your environment values (see [Environment Variables](#environment-variables)).

4. **Start the development server** (Express API + Vite frontend on port `3000`):
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

5. **Type-check & production build**:
   ```bash
   npm run lint
   npm run build
   ```

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | Recommended | MongoDB Atlas connection string. If omitted or unreachable locally, the server falls back to a local JSON store (`data/chromaroom-db.json`). |
| `ADMIN_PASSCODE` | Recommended | Passcode required to claim or promote an Admin account via **Admin Setup**. |
| `JWT_SECRET` | Recommended (Required on Vercel) | 32+ character random secret used to sign JWT session tokens so logins persist across server restarts and serverless instances. |
| `PORT` | Optional | Server port for local/Node runs (defaults to `3000`). |

---

## MongoDB Atlas Setup

1. Create a free M0 cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Database Access**, create a database user with read/write permissions.
3. Under **Network Access**, add `0.0.0.0/0` to the IP Access List so cloud deployments (Vercel / Render / Cloud Run) can connect.
4. Copy the driver connection string into `MONGODB_URI` (include your database name, e.g. `.../chromaroom?retryWrites=true&w=majority`).
5. On first connection, ChromaRoom automatically seeds **60 paint shades**, **6 wall patterns**, **4 showcase projects**, and initial activity logs.

---

## Deploying to Vercel

This repository is preconfigured for Vercel via `vercel.json` and `/api/index.ts`:

1. Push your repository to GitHub.
2. Go to [Vercel](https://vercel.com/) → **Add New Project** → import your GitHub repository.
3. Keep the default settings (`vercel.json` automatically configures `npm run build`, output directory `dist`, `/api/*` serverless routing, and SPA fallback).
4. Open **Project Settings → Environment Variables** and add:
   - `MONGODB_URI`
   - `ADMIN_PASSCODE`
   - `JWT_SECRET` (minimum 16–32+ random characters)
5. Click **Deploy**.

> **Note:** On Vercel, uploaded room photos are validated, EXIF-stripped, and persisted directly inside MongoDB (`roomuploads` collection) because serverless filesystems are read-only. Make sure `MONGODB_URI` is configured in Vercel for persistent accounts, projects, and uploads.

---

## REST API Reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health and active storage mode (`mongodb` / `local-store`) |
| `GET` | `/api/auth/status` | Public | Checks whether an admin exists or `ADMIN_PASSCODE` is active |
| `POST` | `/api/auth/register` | Public | Register a new member account |
| `POST` | `/api/auth/login` | Public | Authenticate and receive a JWT Bearer token |
| `POST` | `/api/auth/admin-setup` | Passcode / First-run | Claim or verify Admin privileges |
| `GET` | `/api/auth/me` | User | Fetch current authenticated user profile |
| `POST` | `/api/users/favorites` | User | Toggle favorite color or pattern |
| `GET` | `/api/colors` | Public | List all active paint shades |
| `POST` | `/api/colors` | Admin | Add a new paint shade |
| `PATCH` | `/api/colors/:id` | Admin | Update shade name, hex, family, or price |
| `DELETE` | `/api/colors/:id` | Admin | Remove a paint shade |
| `GET` | `/api/patterns` | Public | List all wall patterns |
| `POST` | `/api/patterns` | Admin | Add a new wall pattern |
| `DELETE` | `/api/patterns/:id` | Admin | Remove a wall pattern |
| `POST` | `/api/upload` | Public / Optional | Validate JPG/PNG, strip EXIF metadata, and store room photo |
| `GET` | `/api/uploads/:filename` | Public | Serve cleaned uploaded room image |
| `GET` | `/api/projects` | User | List user's saved designs + showcase projects |
| `GET` | `/api/projects/share/:token` | Public | Load a shared design by share token |
| `POST` | `/api/projects` | User | Save a room project & generate share token |
| `DELETE` | `/api/projects/:id` | User / Admin | Delete a saved project |
| `POST` | `/api/activity/pdf-export` | Public / Optional | Record PDF report export event |
| `GET` | `/api/admin/analytics` | Admin | Retrieve KPI counts, top shades, user list, and activity logs |

---

## Visual Accuracy & Privacy Notice

- **Color Accuracy**: Digital previews use CIE L\*a\*b\* luminance preservation to simulate real room lighting and plaster texture. Final painted surfaces may differ slightly depending on screen calibration, primer coat, and ambient room lighting—always test a physical sample swatch before bulk purchase.
- **Privacy**: All uploaded JPG/PNG photos pass through server-side magic-byte checks and EXIF/GPS metadata stripping before storage.
