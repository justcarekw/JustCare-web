

# HouseCare — Booking Website & Admin Dashboard

## Overview
A beautiful, modern booking website for **HouseCare**, a house cleaning service in Kuwait. Customers can browse services, pick a cleaner, choose a date/time, and book — all without creating an account. You (the owner) get a full admin dashboard to manage everything.

---

## Customer-Facing Website

### 1. Landing Page
- Modern, clean hero section with HouseCare branding (logo, tagline, address, working hours)
- "Book Now" call-to-action button
- Overview of services with pricing in KWD
- Section showing the cleaning team (cleaner photos & names)
- Contact info (phone, email, WhatsApp)
- Footer with business hours (Sun–Thu 7AM–11:30PM, Fri 7AM–11PM, Sat 7AM–11:30PM)

### 2. Booking Flow (Step-by-Step)
A guided, multi-step booking process — no registration required:

- **Step 1 — Choose Service**: Select from services like 3-hour cleaning (KWD 13.500), 4-hour cleaning (KWD 14.500), 5-hour cleaning (KWD 15), Bedroom cleaning (KWD 6), etc.
- **Step 2 — Choose Cleaner**: Pick from available cleaners (e.g., Jhoe, Mariam, Thea) or "No preference"
- **Step 3 — Pick Date & Time**: Calendar showing only dates you've made available (next-day minimum, no same-day). Time slots based on your configured schedule.
- **Step 4 — Your Details**: Name, WhatsApp phone number (required — validated as WhatsApp-reachable), optional notes/address
- **Step 5 — Review & Confirm**: Summary card showing service, cleaner, date/time, total price. Customer confirms the booking.
- **Confirmation Screen**: Booking confirmed message with booking reference number

### 3. Design Style
- Modern, elegant, light theme — feels like your own branded website, not a generic SaaS tool
- Teal/green accent colors to match a "clean home" feel
- Mobile-responsive for customers booking from their phones

---

## Admin Dashboard (Owner Only)

### 4. Admin Login
- Simple email/password login — only for you (the owner), not customers
- Protected admin routes

### 5. Manage Services
- Add, edit, or remove services (name, duration, price in KWD, description)
- Enable/disable services from showing to customers

### 6. Manage Cleaners (Staff)
- Add/edit cleaner profiles (name, photo, specialty)
- Activate or deactivate cleaners

### 7. Schedule & Availability
- Calendar-based interface to set which dates and time slots are available for booking
- Block specific dates or times (holidays, breaks)
- Enforce next-day-only booking rule (no same-day)
- Set working hours per day

### 8. View & Manage Bookings
- Dashboard showing all upcoming and past bookings
- Each booking shows: customer name, WhatsApp number, service, cleaner, date/time, price, status
- Mark bookings as confirmed, completed, or cancelled
- Quick WhatsApp link to message the customer directly

---

## Backend (Lovable Cloud / Supabase)

### Database Tables
- **Services** — name, duration, price, description, active status
- **Cleaners** — name, photo, specialty, active status
- **Availability** — date, time slots, linked to cleaners
- **Bookings** — customer name, WhatsApp number, service, cleaner, date, time, price, status, notes
- **Admin user** — authentication for the owner

### Key Rules
- Customers cannot book same-day — only next day or later based on admin availability
- WhatsApp number validation on booking form
- Pricing displayed but no online payment collected

