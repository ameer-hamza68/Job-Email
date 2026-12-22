# Job Alert

Emails you when a software house posts a new job. Runs free on GitHub Actions twice a day (around 12 AM and 12 PM Pakistan time), even when there is nothing new.

Job data for 50+ Pakistani companies comes from the open-source (MIT)
[AbdullahHAK/jobless](https://github.com/AbdullahHAK/jobless) feed, which updates daily.

## Setup

1. Turn on 2-Step Verification on your Google account, then create an app password:
   https://myaccount.google.com/apppasswords
2. Create a new **private** GitHub repo and push this folder:
   ```bash
   git init && git add . && git commit -m "Job alert"
   git branch -M main
   git remote add origin https://github.com/<you>/job-alert.git
   git push -u origin main
   ```
3. Repo > Settings > Secrets and variables > Actions, add:
   - `GMAIL_USER`: your Gmail address
   - `GMAIL_APP_PASSWORD`: the 16-character app password
   - `ALERT_TO` (optional): a different receiving address
4. Actions tab > Job Alert > Run workflow. You get a "Job alert is running" email.

Local check without sending anything: `npm install && npm run dry`

## Filters (config.json)

- `titleIncludes`: e.g. `["intern", "associate", "trainee", "react", "node", "ai"]`. Empty = all titles.
- `titleExcludes`: titles to skip.
- `locationIncludes`: empty = all locations.

## Adding a company the feed doesn't cover

```json
"customSites": [
  { "company": "Example Soft", "url": "https://example.com/careers", "linkPattern": "/careers/.+" }
]
```

`linkPattern` is a regex that individual job links match (hover a job on their page to see it).
This works for normal HTML pages, not pages that load jobs with JavaScript.
A newly added company is recorded silently first; alerts start from its next new job.
