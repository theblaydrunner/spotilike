# Spotilike Setup Guide

This guide walks you through creating a free Spotify Developer App and completing the Spotilike Setup Wizard.

---

## Prerequisites

1. **Active Spotify Premium account** (required by Spotify's 2026 Developer Mode rules to create a developer app).
2. **Docker & Docker Compose** on your homelab/server (or Node.js 24+ for local development).

---

## Step 1: Start Spotilike

```bash
git clone https://github.com/theblaydrunner/spotilike.git
cd spotilike
docker compose up -d --build
```

Open Spotilike in your browser:
- **Local:** `http://127.0.0.1:3000`
- **Homelab / Domain:** `https://spotilike.yourdomain.com`

---

## Step 2: Create Your Spotify Developer App

1. Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and sign in with your Spotify Premium account.
2. Click **Create app**.
3. Fill in:
   - **App name:** `Spotilike` (or anything you like)
   - **App description:** `Self-hosted Liked Songs Manager`
   - **Redirect URI:** Copy the exact Redirect URI shown on Step 1 of Spotilike's Setup Wizard!
     - Local loopback example: `http://127.0.0.1:3000/api/auth/callback` *(Note: Spotify requires `127.0.0.1`, not `localhost`, for HTTP loopback URIs.)*
     - Homelab HTTPS example: `https://spotilike.yourdomain.com/api/auth/callback`
   - **APIs used:** Check **Web API**.
4. Click **Save**, then open **Settings** to copy your **Client ID** and **Client Secret**.

---

## Step 3: Complete the In-App Setup Wizard

1. Paste your **Client ID** and **Client Secret** into Spotilike's Setup Wizard.
2. Click **Connect with Spotify** and approve permissions (`user-library-read`, `playlist-read-private`, `playlist-modify-private`, `playlist-modify-public`).
3. Configure optional enrichment providers (or skip and add them later in **Settings**).
4. Click **Start Initial Sync** — Spotilike imports your Liked Songs library and begins live background syncing automatically.
