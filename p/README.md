# CineBook: Movie Ticket Booking System
Full-stack college project: HTML/CSS/Vanilla JS frontend, Node.js + Express REST API, MySQL database.

## Features
Browse/search/filter movies, showtimes, interactive seat map (seats loaded from MySQL), server-side pricing (10% fee + 5% tax),
double-booking prevention (DB transaction + UNIQUE(show_id, seat_id)), demo payment (success/failure), booking history, cancellation (up to 2h before show),
registration/login with bcrypt and sessions.

## Quick start (automatic)
1. `npm install`
2. Copy `.env.example` to `.env` and set `DB_PASSWORD` to your MySQL password.
3. `npm run setup` creates the database, loads 50 movies and starts the site at http://localhost:3000.
4. Real posters download automatically in the background (needs internet, no API key). Refresh the page after a minute. Movies without a match keep a colour placeholder.
Next time just run `npm start`.

## Setup (manual alternative)
1. Install Node 18+ and MySQL 8+.
2. `npm install`
3. `cp .env.example .env` and set your DB password.
4. `mysql -u root -p < database/schema.sql` then `mysql -u root -p < database/seed.sql`
5. `npm start` and open http://localhost:3000

## Structure
`frontend/` pages, css, js | `backend/` server.js, config/db.js | `database/` schema.sql, seed.sql

## Notes
Payments are a demo simulation. No card data is collected. Never commit `.env`.
## Screenshots
_Add screenshots here._

## Real movie posters WITHOUT any API key
Run `npm run posters:wiki` (internet needed, after the database is loaded). It takes each film's poster from its Wikipedia article, only accepting a page that is a film from the right year, verifies the image, saves it in `frontend/assets/posters/` and updates MySQL. Then run `npm run posters:check` and `npm start`. Wikipedia film posters are copyrighted promotional images shown under fair use, so use them for your college project only and do not republish them commercially.

## Real movie posters with an API key (alternative)
Posters are NOT bundled. The site shows generated placeholders until you run this on your own computer (needs internet):
1. Create a free account at themoviedb.org, then Settings > API, and copy the API key (or the read access token).
2. Put it in `.env`: `TMDB_API_KEY=your_key`
3. Make sure MySQL is set up (schema.sql and seed.sql loaded) and `.env` DB details are correct.
4. `npm run posters` saves real posters to `frontend/assets/posters/` and their paths to MySQL. Use `npm run posters:online` to store TMDB URLs instead.
5. `npm run posters:check` verifies every poster loads. Any FAIL line names the movie to fix by hand (save its image as `frontend/assets/posters/<movie-name>.jpg`).
6. `npm start`, open http://localhost:3000 and press Ctrl+F5 to refresh the cache.
Each movie is matched by title, language and release year, and every image is verified before it is saved. Credit TMDB in your project.

### Using OpenPosterDB
The script uses https://openposterdb.com by default (the hosted docs are at openposterdb.com/docs). To use your own instance, set `OPENPOSTERDB_URL` and optionally `OPENPOSTERDB_KEY` (default `t0-free-rpdb`) in `.env`. `npm run posters` then downloads posters from it using each movie's TMDB id (found through your `TMDB_API_KEY`), with rating badges turned off. If openposterdb.com rejects the key (401), request a key there or use your own instance. Set `OPENPOSTERDB_URL=` to empty to use TMDB images directly.
