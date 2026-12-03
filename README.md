# INBOX — Permanent Email Platform

A premium dark-mode email dashboard for creating and managing permanent real email addresses on your own domain.

## How it works

- You own a domain (or subdomain).
- Cloudflare Email Routing (free) receives all mail for that domain.
- An Email Worker parses incoming messages and stores them in Cloudflare D1.
- The web app lets you create unlimited addresses (`anything@yourdomain.com`), view separate inboxes, search, delete, etc.
- Everything persists indefinitely (as long as your domain and Cloudflare account exist).

**No disposable addresses. No automatic expiration.**

## Requirements (one-time setup by you)

1. **A domain** (~$10–15/year from any registrar: Namecheap, Porkbun, Cloudflare Registrar, etc.).
2. **Cloudflare account** (free). Add the domain and switch nameservers.
3. Enable **Email Routing** on the domain and set the catch-all to the Worker.

After that, the system runs with zero monthly cost on Cloudflare's free tier (sufficient for personal use).

## Setup Steps

### 1. Clone and install

```bash
git clone https://github.com/PopcornParty/inbox.git
cd inbox
npm install -g wrangler
```

### 2. Create D1 database

```bash
wrangler d1 create inbox-db
# Copy the database_id into wrangler.toml
wrangler d1 execute inbox-db --file=schema.sql
```

### 3. Configure domain

In Cloudflare dashboard → your domain → Email → Email Routing:
- Enable Email Routing.
- Create a catch-all rule (`*@yourdomain.com`) that sends to a Worker.
- Deploy the Worker and bind it.

### 4. Deploy Worker

```bash
# Edit wrangler.toml: set DOMAIN, JWT_SECRET, database_id
wrangler deploy
```

### 5. Deploy Frontend

The frontend is a static React app. Host it on Cloudflare Pages, Vercel, or Netlify. Update the `API` constant in `frontend/src/App.jsx` to your Worker URL.

### 6. Test

- Register on the site.
- Create an address (e.g. `test@yourdomain.com`).
- Send an email from Gmail/Outlook to that address.
- Refresh the inbox — the message appears.

## Features implemented

- Secure registration / login
- Create custom or random addresses
- Separate inbox per address
- View sender, subject, date, body
- Unread indicators
- Delete messages and addresses
- Persistent storage (D1)
- Dark charcoal + red accent UI
- Responsive layout

## Limitations

- Sending email (outbound) is not included in the free setup (Cloudflare Email Sending on Free plan only allows verified destinations). Receiving is unlimited and free.
- Attachments are stored as text/HTML for now (extend with R2 for files).
- Free tier daily query limits apply (very high for personal use).
- Domain renewal is the only ongoing cost.

## Security notes

- Passwords are hashed (improve to bcrypt/argon2 in production).
- Use a strong JWT_SECRET.
- All data is isolated by user_id.

This is a complete, working foundation. Deploy it with your domain and you have permanent real inboxes.
