# RoomReview – AI-Powered Interior Design & Renovation Planning

RoomReview is an AI-powered interior design and renovation planning application that helps users analyze their rooms, explore design makeovers, estimate renovation materials, and plan improvements within a budget.

## Live Demo

https://room-review-drab.vercel.app

## Key Features

### 1. AI Room Analysis
- Upload a room photo for AI-based analysis.
- Identify visible room conditions, furniture, lighting, and design characteristics.
- Receive practical suggestions and renovation considerations.
- Get indicative budget estimates based on the analysis.

### 2. AI Design Studio
- Generate redesigned room previews from uploaded room photos.
- Explore styles such as Modern, Minimalist, Scandinavian, and Traditional Indian.
- Create design inspiration while aiming to preserve the existing room layout and perspective.

### 3. Budget Optimizer
- Plan renovation items within a defined budget.
- Uses the **0/1 Knapsack algorithm** to select a useful combination of items.
- Considers item cost and priority to maximize overall benefit without exceeding the budget.

### 4. Material Calculator
Estimate quantities and costs for common renovation materials, including:
- Paint
- Tiles
- Wallpaper
- Curtain fabric

Calculations can account for wastage and estimated material costs.

### 5. Renovation Planning
- Organize renovation ideas and material requirements.
- Review estimated expenses.
- Support informed, budget-conscious room improvement decisions.

## Technology Stack

| Area | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling and UI | Tailwind CSS |
| Backend Services | Supabase |
| Database | Supabase PostgreSQL |
| AI | Google Gemini API |
| Server-side AI Integration | Supabase Edge Functions |
| Deployment | Vercel, Render |
| Version Control | Git, GitHub |

## Application Architecture

1. The user uploads a room image or enters renovation details through the React frontend.
2. The frontend communicates with Supabase services.
3. Supabase Edge Functions securely call the Gemini API for supported AI features.
4. The application displays the generated analysis or makeover results.
5. The budget optimizer and material calculator perform planning calculations in the application.

## Project Structure

```text
RoomReview/
└── project/
    ├── public/
    ├── src/
    ├── supabase/
    │   └── functions/
    │       ├── ai-room-analysis/
    │       └── ai-room-makeover/
    ├── package.json
    ├── package-lock.json
    └── vite.config.ts
```

## Getting Started

### Prerequisites

- Node.js and npm
- A Supabase project
- A Google Gemini API key for AI features

### 1. Clone the Repository

Replace the placeholder with your actual GitHub repository URL.

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd RoomReview
```

If the frontend is inside a `project` folder:

```bash
cd project
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the Vite application root:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Use the exact variable names expected by your application's Supabase client.

### 4. Configure Supabase and Gemini

- Create or select your Supabase project.
- Configure the database and required access policies.
- Deploy the required Supabase Edge Functions, including `ai-room-analysis` and `ai-room-makeover`.
- Add your Gemini API key as a Supabase secret named `GEMINI_API_KEY`.

Using Supabase CLI:

```bash
supabase secrets set GEMINI_API_KEY=your_gemini_api_key
```

Never expose the Gemini API key in frontend code or commit private keys to GitHub.

### 5. Run the Application

```bash
npm run dev
```

Open the local URL displayed by Vite in your terminal.

### 6. Build for Production

```bash
npm run build
```

The production build is generally generated inside the `dist` directory.

## Deployment

### Vercel

1. Push the project to GitHub.
2. Import the repository into Vercel.
3. Set the root directory to the folder containing the frontend `package.json`.
4. Select the Vite framework preset.
5. Set the build command to `npm run build`.
6. Set the output directory to `dist`.
7. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
8. Deploy the project.

If the application uses client-side routes, configure a rewrite so route refreshes resolve to `index.html`.

### Render

1. Create a Static Site on Render and connect your GitHub repository.
2. Set the root directory to the folder containing the frontend `package.json`.
3. Set the build command to `npm install && npm run build`.
4. Set the publish directory to `dist`.
5. Add the required public Vite environment variables.
6. Deploy the site.

## Security Notes

- Keep the Gemini API key in Supabase Edge Function secrets.
- Never expose Supabase service-role keys in frontend code.
- Do not commit `.env` files containing secrets.
- Use appropriate Supabase Row Level Security policies.
- Only expose the public/anon key in the frontend when database policies are configured correctly.

## Troubleshooting

### Gemini API Quota or Rate-Limit Error (429)

A `429 RESOURCE_EXHAUSTED` response usually means the API quota or rate limit has been reached. It does not automatically mean the API key is invalid.

Possible solutions:
- Wait and retry after the quota window resets.
- Avoid sending multiple AI requests simultaneously.
- Reduce image size and unnecessary prompt content.
- Check model limits and quota in Google AI Studio.
- Handle rate-limit errors gracefully in the application.

### Supabase Function Errors

- Confirm that the required Edge Functions are deployed.
- Confirm that `GEMINI_API_KEY` is configured as a Supabase secret.
- Check function logs in the Supabase dashboard.
- Verify that the frontend calls the correct function names and project URL.

### Environment Variable Changes Are Not Reflected

After changing Vite environment variables, restart the local development server. For deployed applications, update the hosting environment variables and trigger a new deployment.

## Future Improvements

- More interior design styles and customization options.
- Improved renovation cost estimates using regional pricing.
- Save and compare multiple room makeover designs.
- Exportable renovation plans and material reports.
- Additional accessibility and usability improvements.

## Author

**Tanvi Mahajan**

Computer Science and Design  
Pune, Maharashtra, India

---

**RoomReview** – Analyze, redesign, and plan your room improvements with AI.

