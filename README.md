# SOLDOUT – Cricket Auction Desk
> *Build your team. Win the game.*

**SOLDOUT** is a full-stack MERN + Socket.IO cricket player auction platform built for local tournaments, college leagues, and friend groups. Team owners raise hands offline while the organizer records bids in real time, and owners/spectators watch live.

## Tech Stack
- **Backend:** Node.js, Express.js, MongoDB + Mongoose, Socket.IO, JWT + bcryptjs, Multer (+ optional Cloudinary), Zod, Helmet, CORS, express-rate-limit
- **Frontend:** React (Vite), Tailwind CSS v4, Framer Motion, Zustand, Axios, React Router, Lucide Icons

## Project Structure
```
soldout/
├── client/   # React + Vite frontend
└── server/   # Express + Mongoose + Socket.IO backend
```

## Setup Steps

### 1. Prerequisites
- Node.js 18+
- MongoDB running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas URI

### 2. Configure Environment Variables
Copy the `.env.example` files in both `server/` and `client/`:
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Update `JWT_SECRET` and `MONGODB_URI` in `server/.env` as needed. Cloudinary credentials are optional; if omitted, uploaded logos and player photos are stored in `server/uploads/`.

### 3. Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### 4. Seed Demo Data (1 Auction, 6 Teams, 40 Players)
```bash
npm run seed
```
Demo Organizer Credentials:
- **Email:** `organizer@soldout.app`
- **Password:** `Password123!`

### 5. Run Development Servers
In two terminals:
```bash
npm run dev:server
npm run dev:client
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api`
