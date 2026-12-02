# QA Time Manager
 
A web app for manual QA testers to plan testing time, run functional and GUI checklists, and write Jira-ready bug reports with AI.
 
**Live demo:** https://qa-time-manager.vercel.app/
 
The demo contains a BurgerShop project with two modules (Menu and Cart) and six real bugs from my BurgerShop testing task, so every page can be explored without entering data first.
 
> The demo has no login: all visitors share the same data.
 
## Why I built it
 
During my QA traineeship, my hardest problem was time management. Testing and bug reporting took longer than planned, and I spent too much time on some parts and too little on others. The app answers three questions a tester has during a testing session:
 
1. How much time do I have, and how should I split it between modules?
2. Where am I behind the plan, and how should I re-plan the remaining time?
3. How can I write correct bug reports faster?
## Features
 
| Area | What it does |
| --- | --- |
| **Projects** | Web or Mobile projects with environment (OS + browser, or device + OS), version, deadline, time budget and application URL. "Create new version" copies all modules and checklist items and resets statuses, results and timers. |
| **Checklists** | A Functional and a GUI checklist per module. Severity follows a corporate Jira scale (Critical, Major, Average, Minor, Enhancement); Functional items have a test design category (Positive, Negative, Boundary, Edge). Fail requires an actual result, Blocked and Skipped require a comment. |
| **AI checklist generation** | Generates checklist items from a requirement or page description. Items appear in a preview first; the tester can uncheck items and change severity before saving. Existing items are detected and marked. |
| **Time planner** | Reserves a share of the budget for bug reporting, then splits the testing time across modules by the severity weight of their items. Suggests a testing order (modules with more Critical and Major items first). Re-plan mode splits the remaining time by the items that are not run yet. |
| **Time tracking** | Start / Pause / Resume / Finish timer per module, one timer at a time across the app. Planned vs actual time in green, amber and red. |
| **Bug reports** | AI writes a bug report from a failed item: environment, Where: What: When summary, steps to reproduce, actual and expected result. Reports can be edited and move through Draft, Ready and Reported to Jira. Similar reports trigger a duplicate warning. Bug reporting time is tracked separately. |
| **Export** | Copy summary and description in Jira format; CSV export of bug reports and test results. |
| **Dashboard** | Executed %, pass rate, bugs by severity, planned vs actual time per module, average time per bug report, comparison between versions. |
 
## Screenshots
 
 
| Project and time planner | Checklist | Bug report |
| --- | --- | --- |
| <img width="300" alt="project_page" src="https://github.com/user-attachments/assets/4e15be5a-f846-46d8-b2ce-0ceb394eb30b" /> | <img width="300" alt="checklist" src="https://github.com/user-attachments/assets/596e2f95-d0e4-415b-8e6b-0c8c5d107efe" /> | <img width="300" alt="bug-reports" src="https://github.com/user-attachments/assets/9b53e779-b90a-40f9-b10b-da1f37732b74" /> |
 
## Tech stack
 
- **Framework:** Next.js 16 (App Router), TypeScript, Tailwind CSS
- **Database:** PostgreSQL on Neon, Prisma ORM
- **AI:** Google Gemini API (primary), Groq API (fallback)
- **Hosting:** Vercel
AI is called only from server code, and API keys never reach the browser. Every AI answer is requested as JSON and validated before it is shown. User text is passed to the model as data inside delimiters, so instructions written in a description are ignored.
 
## How it was built
 
I wrote the requirements and the prompts, and built the app with **Claude Code** in nine phases: skeleton, database, projects, checklists, AI checklists, time planner, bug reports, export and dashboard, deployment. After each phase I reviewed the plan and the result. After the main features were done, I tested the app myself and sent two rounds of bug fixes.
 
The development chat is in [docs/claude-code-chat.md](docs/claude-code-chat.md).
 
## Run locally
 
Requirements: Node.js (LTS), a PostgreSQL database (for example a free Neon project), a Google Gemini API key and a Groq API key.
 
```bash
npm install
cp .env.example .env      # fill in the values below
npx prisma migrate deploy # create the database tables
npm run dev
```
 
Open http://localhost:3000.
 
| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by the app (pooled connection on Neon) |
| `DIRECT_URL` | Direct PostgreSQL connection string, used only by Prisma migrations |
| `GEMINI_API_KEY` | Google Gemini API key |
| `GROQ_API_KEY` | Groq API key |
 
## Known limitations
 
- No login: all visitors share the same data.
- The AI rate limit (5 requests per minute) is kept in server memory, so on Vercel it is best-effort protection.
- Free-tier AI models limit the size and detail of generated checklists.
- The duplicate warning uses word similarity, so a strongly reworded duplicate may not be detected.
 
