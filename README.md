# RoomRevive  – AI-Powered Interior Design & Renovation Planning

RoomRevive is an AI-powered interior design and renovation planning platform that helps users transform their living spaces through intelligent room analysis, realistic AI makeovers, budget optimisation, and material calculations.

The application combines Artificial Intelligence, full-stack web development, and algorithmic optimisation to simplify interior design and renovation planning.

## 🌐 Live Demo

**Live Website:** https://room-review-drab.vercel.app

## ✨ Key Features

### 1. AI Room Analysis
- Upload room photographs for AI-powered analysis.
- Uses Google Gemini Vision through Supabase Edge Functions.
- Analyses room conditions, lighting, furniture, and structural aspects.
- Provides safety observations and estimated renovation budgets.

### 2. AI Design Studio – Room Makeover
- Transforms uploaded room photographs into AI-generated interior designs.
- Supports multiple interior design styles:
  - Modern
  - Minimalist
  - Scandinavian
  - Traditional Indian
- Generates personalised makeover concepts while aiming to preserve the original room layout and perspective.

### 3. Budget Optimisation
- Implements a 0/1 Knapsack optimisation algorithm using TypeScript.
- Selects renovation items based on cost and priority scores.
- Helps maximise renovation benefits within a specified budget.

### 4. Material Calculator
Calculates estimated renovation material requirements, including:
- Paint quantity in litres.
- Tile box requirements.
- Wallpaper roll requirements.
- Curtain fabric requirements.
- Material costs and wastage calculations.

### 5. Renovation Planning
- Budget planning and expense management.
- Material estimation and cost breakdowns.
- Personalised room improvement recommendations.
- Renovation planning support.

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, TypeScript, Vite |
| Backend Services | Supabase |
| Database | Supabase PostgreSQL |
| AI Integration | Google Gemini |
| Serverless Functions | Supabase Edge Functions |
| Styling | Project-configured CSS and UI libraries |
| Deployment | Vercel, Render |
| Version Control | Git, GitHub |

## 🏗️ System Architecture

The application follows a modern full-stack architecture:

1. Users interact with the React and TypeScript frontend.
2. Room photographs and user inputs are processed through application workflows.
3. AI requests are sent to Supabase Edge Functions.
4. Google Gemini handles AI-based room analysis and makeover generation.
5. Supabase PostgreSQL manages application data.
6. Row Level Security (RLS) policies help protect user data.
7. The frontend is deployed through Vercel and Render.

### AI Edge Functions

- `ai-room-analysis` – Handles AI-powered room image analysis.
- `ai-room-makeover` – Handles AI-powered interior makeover generation.

## 🧠 Algorithm Implementation

### 0/1 Knapsack Budget Optimisation

RoomRevive AI implements a deterministic 0/1 Knapsack algorithm in TypeScript.

**Objective:** Maximise the total renovation priority score while ensuring that the total selected cost does not exceed the user's budget.

The algorithm evaluates available renovation items and selects an optimal combination based on their cost and priority.

## 🚀 Getting Started

### Prerequisites

- Node.js
- npm
- Git
- Supabase account
- Google Gemini API key

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
```

### 2. Navigate to the Project Directory

```bash
cd RoomRevive-AI
cd project
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project directory.

Add the following:

```env
VITE_SUPABASE_URL=YOUR_SUPABASE_PROJECT_URL
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLIC_KEY
```

Use your actual Supabase project URL and public anon or publishable key.

### 5. Configure Supabase

- Connect your Supabase project.
- Configure the required database tables and RLS policies.
- Deploy the required Edge Functions:
  - `ai-room-analysis`
  - `ai-room-makeover`

### 6. Configure Gemini API

Add your Gemini API key to Supabase Secrets.

Secret name:

```text
GEMINI_API_KEY
```

**Important:** Never expose your Gemini API key or Supabase service-role key in frontend code or GitHub.

### 7. Run the Application

```bash
npm run dev
```

### 8. Build the Application

```bash
npm run build
```

If configured in `package.json`, run:

```bash
npm run typecheck
npm run lint
```

## ☁️ Deployment

### Vercel Deployment

The frontend is deployed on Vercel.

**Live URL:** https://room-review-drab.vercel.app

Deployment configuration:

| Setting | Value |
|---|---|
| Framework | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | `npm install` |

Configure the required Supabase frontend environment variables in the Vercel dashboard.

### Render Deployment

The application frontend is also deployed as a Render Static Site.

Typical configuration:

| Setting | Value |
|---|---|
| Build Command | `npm install && npm run build` |
| Publish Directory | `dist` |

## 🔐 Security

- API keys are managed through server-side Supabase Secrets.
- Supabase Row Level Security policies help protect database records.
- Sensitive credentials should never be committed to GitHub.
- Frontend environment variables contain only public configuration.
- AI requests are handled through Supabase Edge Functions.

## ⚙️ Troubleshooting

### Gemini API 429 Error

A 429 Resource Exhausted error indicates that the Gemini API quota or rate limit has been exceeded.

Possible solutions:
- Wait for the retry interval.
- Reduce unnecessary input tokens.
- Avoid multiple simultaneous AI requests.
- Check Google AI Studio usage and rate limits.

Rate Limit Dashboard:

https://aistudio.google.com/rate-limit

### AI Features Not Working

Check the following:
- Supabase Edge Functions are deployed.
- `GEMINI_API_KEY` is configured in Supabase Secrets.
- Supabase project URL is correct.
- Frontend environment variables are configured correctly.
- Supabase function logs for errors.

## 🔮 Future Enhancements

- Additional interior design styles.
- More advanced AI-powered recommendations.
- Enhanced renovation cost estimation.
- Improved project tracking and reporting.
- Expanded material and furniture recommendations.

## 👩‍💻 Author

**Tanvi Mahajan**

- GitHub: https://github.com/Tanvi-Ajay-Mahajan
- Live Project: https://room-review-drab.vercel.app

---

**RoomRevive AI – Transform Your Space, Plan Your Budget, and Redesign with AI.**
