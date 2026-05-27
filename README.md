# DevPulse — GitHub Explorer

A production-ready API Integration Web Application that dynamically fetches and displays real-time data from the GitHub REST API v3.

## Live Demo

Deploy to [GitHub Pages](https://pages.github.com), [Netlify](https://netlify.com), or [Vercel](https://vercel.com) — no build step required.

---

## Features Implemented

### API Integration
- **GitHub REST API v3** — live repository search, trending repos, repo details, topics
- Fetch API with async/await
- In-memory + sessionStorage caching (5-minute TTL) to minimize API calls
- GitHub rate limit detection with user-friendly error messages

### Dynamic Data Rendering
- Repository cards with avatar, name, description, topics, stats, language
- Trending repositories with rank badges (gold/silver/bronze)
- Repository detail modal with full stats grid

### Advanced UI/UX
- **Glassmorphism** dark/light UI with gradient backgrounds
- Animated particle canvas in hero section
- Floating orb background animations
- Smooth hover effects on all cards
- AOS (Animate On Scroll) for section reveals
- Animated gradient text

### Search & Filtering
- Real-time search with **debounced** input (400ms)
- Live search suggestions dropdown
- Language filter (JS, TS, Python, Rust, Go, Java, C++, Swift, Kotlin)
- Topic filter (Web, ML, DevOps, Mobile, Game, Security, Blockchain)
- Sort options (Stars, Forks, Recently Updated, Help Wanted)
- Active filter chips with individual removal
- Hero search bar with suggestions

### Loading & Error Handling
- **Skeleton loading screens** for all data grids
- Spinner in modal while loading
- API error states with retry buttons
- Empty state UI with helpful messages
- Toast notifications for user actions

### Responsive Design
- Mobile-first responsive grid (1 → 2 → 3 columns)
- Hamburger mobile navigation
- Responsive modal and filter panel
- Tested on mobile, tablet, desktop, and large screens

### Performance Optimization
- Lazy loading images (`loading="lazy"`)
- API response caching (in-memory + sessionStorage)
- Debounced search to reduce API calls
- Efficient DOM manipulation (innerHTML batching)
- RequestAnimationFrame for particle animation

### Additional Features
- **Dark/Light mode toggle** with localStorage persistence
- **Favorites/Bookmark system** with localStorage
- Favorites badge counter in navbar
- Animated counters in hero stats
- Trending tabs (Today / This Week / This Month)
- Pagination with smart ellipsis
- Keyboard navigation (Enter/Space on cards, Escape to close modal)
- ARIA labels and semantic HTML for accessibility

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Markup | HTML5 (semantic) |
| Styling | CSS3 (custom properties, grid, flexbox, animations) |
| Logic | Vanilla JavaScript ES6+ |
| API | GitHub REST API v3 |
| Animations | AOS (Animate On Scroll), CSS keyframes, Canvas API |
| Icons | Font Awesome 6 |
| Fonts | Inter + JetBrains Mono (Google Fonts) |

---

## Project Structure

```
alfido task 3/
├── index.html      # Main HTML with all sections
├── style.css       # Complete CSS (variables, components, responsive)
├── app.js          # All JavaScript logic
└── README.md       # This file
```

---

## API Used

**GitHub REST API v3** — `https://api.github.com`

Endpoints used:
- `GET /search/repositories` — search and trending repos
- `GET /repos/{owner}/{repo}` — repository details
- `GET /repos/{owner}/{repo}/topics` — repository topics

No authentication required (60 requests/hour unauthenticated).

---

## Challenges & Solutions

| Challenge | Solution |
|-----------|----------|
| GitHub API rate limits | In-memory + sessionStorage caching with 5-min TTL |
| Search performance | Debounced input (400ms) to batch requests |
| XSS prevention | `escapeHtml()` utility on all API data |
| Large result sets | Pagination (GitHub caps at 1000 results) |
| Responsive modal | CSS transform + overflow-y scroll |

---

## Optimization Techniques

- **Caching**: Two-layer cache (Map + sessionStorage) avoids redundant API calls
- **Debouncing**: Search input waits 400ms before firing API request
- **Lazy images**: `loading="lazy"` defers off-screen image loading
- **Batched DOM**: Cards built as HTML strings and inserted in one `innerHTML` assignment
- **RAF animation**: Particle canvas uses `requestAnimationFrame` for smooth 60fps

---

## Future Improvements

- Add GitHub OAuth for higher rate limits (5000 req/hour)
- Infinite scroll as alternative to pagination
- User profile pages with contribution graphs
- Chart.js integration for language distribution charts
- Voice search using Web Speech API
- PWA support with service worker caching
- Compare repositories side-by-side

---

## Deployment

### GitHub Pages
```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/devpulse.git
git push -u origin main
# Enable GitHub Pages in repo Settings → Pages → main branch
```

### Netlify
Drag and drop the project folder to [app.netlify.com/drop](https://app.netlify.com/drop)

### Vercel
```bash
npx vercel --prod
```

---

*Built with ❤️ for the open-source community. Data provided by [GitHub API](https://docs.github.com/en/rest).*
