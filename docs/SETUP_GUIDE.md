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
     - Local or LAN HTTP homelab (`http://192.168.x.x:8788`): Spotilike automatically uses Spotify-approved `http://127.0.0.1:8788/api/auth/callback` (Spotify rejects plain LAN IP `http://` URIs with `redirect_uri: Insecure`).
     - Homelab HTTPS reverse proxy: `https://spotilike.yourdomain.com/api/auth/callback`
   - **APIs used:** Check **Web API**.
4. Click **Save**, then open **Settings** to copy your **Client ID** and **Client Secret**.

---

## Step 3: Complete the In-App Setup Wizard

1. Paste your **Client ID** and **Client Secret** into Spotilike's Setup Wizard and click **Save & Open Spotify Login**.
   - **If accessing via LAN HTTP (`http://192.168.x.x:8788`):** Spotify opens in a new tab and redirects to `http://127.0.0.1:8788/api/auth/callback?code=...`. Simply copy that full URL from the new tab's address bar and paste it into the **LAN HTTP Quick Finish** box in Spotilike — no HTTPS or reverse proxy required!
   - **If accessing via HTTPS or `127.0.0.1`:** Spotilike completes the login automatically.
2. Approve Spotify permissions (`user-library-read`, `playlist-read-private`, `playlist-modify-private`, `playlist-modify-public`).
3. Click **Start Initial Liked Songs Import** — Spotilike imports your Liked Songs and begins live background syncing + metadata enrichment automatically.
