# PRISM

161 small browser tools in one colorful Chrome extension. New tab, command palette, tab tools, a real site blocker, job-hunt helpers, a QA kit, PDF and image tools, a screen recorder and more.

Start with the command palette (**Alt+K**). Enter `1,250.25 lakh` to convert a grouped amount. The numeric result is 125,025,000. On sites where you enable the lakh converter, selecting `12,50,000` should show 12.5 lakh.

Settings are stored locally. Some optional tools contact external services when you enable them. No account is required. Run `npm install` once, then `node --test tests/*.test.cjs` to check the local helpers, and `xvfb-run -a node tests/e2e/run.mjs` to record a flow in a real Chrome, export it and replay it (Chrome for Testing or Chromium; branded Chrome no longer accepts `--load-extension`).

![New tab, dark](docs/screenshots/newtab-dark.png)

| Popup (Alt+K) | Settings | Job tracker |
|---|---|---|
| ![Popup](docs/screenshots/popup-light.png) | ![Settings](docs/screenshots/options-dark.png) | ![Jobs](docs/screenshots/tools-jobs.png) |
| ![Tatkal countdown](docs/screenshots/tatkal-light.png) | ![Search: your apps first](docs/screenshots/newtab-search.png) | ![Live timers](docs/screenshots/live-timers.png) |

| All tools | PDF Studio | Popup search |
|---|---|---|
| ![All tools](docs/screenshots/tools-home.png) | ![PDF Studio](docs/screenshots/pdf-studio.png) | ![Popup search](docs/screenshots/popup-search.png) |

Full list: [docs/FEATURES.md](docs/FEATURES.md).

## What is inside

- **New tab**: clock, one-line focus, search box that also does math (`= 12*18%`, `2.5 lakh in million`) and searches a site when you type its full name first (`youtube lofi`, `chatgpt explain X`, `claude`, `gemini`, `google`), quick links (they show first when your search matches them), to-do, weather (asks for your city, or uses your location only when you click "Use my location"), countdowns, recently closed tabs, a live Tatkal countdown, task timer and Pomodoro with ticking seconds, flashcards.
- **Command palette**: press `Alt+K` anywhere. Search open tabs, bookmarks, history and about 110 actions.
- **Tabs**: collapse all tabs into a list, named sessions, close duplicates, snooze a tab, sort and group by site, auto-sleep idle tabs.
- **Focus**: a blocker that stops the page before it loads, schedules, daily time allowance, lockdown mode, Pomodoro on the toolbar icon, "why are you here?" prompt, time dashboard, feed hider, scroll stopper, grayscale sites.
- **AI without keys**: uses Chrome's on-device AI (Gemini Nano, Translator) when your Chrome has it. When it does not, PRISM opens ChatGPT, Claude or Gemini in a new tab with your text already filled in. You pick the chat in Settings.
- **Reading**: reader mode, page to Markdown, tables to CSV, reading list with an offline copy, highlights that come back when you revisit, recipe mode, real publish date, read aloud.
- **QA / dev kit**: test case recorder (steps, screenshots, locators and the data used, exportable and replayable), bug report with console errors, Playwright locator picker, fake-data form filler, right-click test strings, JSON viewer, cookie and localStorage editor, ruler, colour picker, broken-link check, accessibility and speed checks.
- **Job hunt**: save a job in one click, pipeline board with CSV export, keyword highlighter, application autofill from your profile, filter promoted/applied jobs on LinkedIn, Naukri and Indeed, job age and applicant count on LinkedIn.
- **Files and capture**: full-page screenshot with arrows/boxes/blur, PDF Studio (16 local operations including merge, split, reorder, crop, page numbers, watermark, resize, flatten forms and attach files), fill and sign a PDF, images to PDF, compress an image under 200 KB, screen recorder with mic and webcam bubble (download as MP4), "save the last 30 seconds" replay buffer, video to GIF. All done in the browser; nothing is uploaded.
- **India daily life**: lakh/crore ↔ million on any number you select, PAN/Aadhaar/phone masking before screenshots, IRCTC passenger fill (you still solve the captcha and press every button).
- **Gmail**: saved-reply templates, read-tracker blocking, unsubscribe chip, "you forgot the attachment" check.
- **Trust and safety**: warning on lookalike, punycode and shortened links; a note on the first visit to a new site.

## Install (5 minutes, no coding)

PRISM is not on the Chrome Web Store. You load it yourself. This is safe and normal for your own extensions.

1. **Download the code.** On this page click the green **Code** button, then **Download ZIP**. Unzip it. You get a folder called `prism-main`.
   Keep this folder where it is. Chrome runs PRISM from it; if you delete it, PRISM stops.
2. **Open the extensions page.** In Chrome, type `chrome://extensions` in the address bar and press Enter.
3. **Turn on Developer mode.** Switch at the top right.
4. **Load PRISM.** Click **Load unpacked** and choose the `prism-main` folder (the one that has `manifest.json` inside).
5. **Pin it.** Click the puzzle icon in the toolbar, then the pin next to PRISM.
6. Chrome asks whether to keep the new tab page. Click **Keep it** to use PRISM's new tab. (If you do not want it, turn off the "New tab" features in Settings and choose **Change it back**.)

The Settings page opens by itself the first time.

## Your first 2 minutes

1. **Choose where page features may run.** In Settings > **Site access**, click a pack like **Job sites** or **YouTube**, or **All sites**. Chrome asks you to confirm. Until you do this, PRISM does not touch any website.
2. Open any page and press **Alt+K**. Type `dup` and press Enter to close duplicate tabs. Type `screen` for a full-page screenshot.
3. Open a new tab and type `= 18% of 1250000` in the box.
4. Select a number like `12,50,000` on a page (with that site allowed) to see it in lakh and million.

Turn anything off in Settings. Every feature has its own switch and its own settings, and there is a search box.

## Test case recorder

Record a flow once on your own app and get both halves of a test case: the steps with a screenshot and a stable locator, and the data that was typed into each field.

![Recorder running on the demo app](docs/screenshots/caserec-recording.png)

1. Open your app, press **Alt+K**, type `record a test case` and press Enter. The PRISM bar appears at the bottom left.
2. Click and type the flow. Each click and each field becomes one step, with a screenshot and the most stable locator PRISM can find. Hover an element while recording to see which locator it will use.
3. Press **Stop**. The case opens in the studio: fix the expected results, rename the data variables, then export.

| Studio | At 390px | After a replay |
|---|---|---|
| ![Studio](docs/screenshots/caserec-studio.png) | ![Studio at phone width](docs/screenshots/caserec-studio-mobile.png) | ![Replay result](docs/screenshots/caserec-replay.png) |

**What a step holds.** The action, an expected result (pre-filled from what the page actually did), the data used as a named variable, the locator ladder, a screenshot with the element boxed, and a warning when the element is not stable.

**Locators, most stable first.** PRISM tries each rung and keeps the first one that matches exactly one element:

| # | Strategy | Example |
|---|---|---|
| 1 | test attribute | `getByTestId('signin-email')` |
| 2 | hand-written id | `#password` |
| 3 | label | `getByLabel('Email address')` |
| 4 | name attribute | `input[name="email"]` |
| 5 | role + accessible name | `getByRole('button', { name: 'Sign in' })` |
| 6 | text | `getByText('Forgot password?')` |
| 7 | CSS path | `div.card > form > div.field:nth-of-type(1) > input` |

Ids that look generated (`react-1x9f2k`, `:r7:`, hex blobs, long digit runs) and hashed classes are skipped, because the next build changes them. When only a CSS path matches, the step is marked low confidence and the export says so: that is the element that needs a `data-testid`.

**Export.** One zip with `testcase.md`, `testcase.csv`, `testdata.csv`, `steps.json` and one screenshot per step. The markdown is the handover document; the CSV is one row per step for TestRail, Zephyr or a spreadsheet. Passwords and one-time codes are masked in both unless you tick "Include hidden values".

**Replay.** "Replay in this tab" walks the recorded steps with the current dataset. Change a value in the table first and the same steps run with the new data. Each step reports pass or fail with the reason, for example `Element not found: button "Create ticket" (getByTestId('create-ticket'))`.

Example output, recorded on [tests/fixtures/app.html](tests/fixtures/app.html): [examples/sign-in-flow](examples/sign-in-flow).

**Limits, honestly.**

- Screenshots need **All sites** access in Settings (Chrome's `captureVisibleTab` requires it) or a recording started from the toolbar button. Without it the steps still record with no screenshots, and the studio says why.
- Chrome for Android does not run extensions, so recording is desktop only. The studio and the exported document open fine at phone width.
- An element inside a page's own shadow root is recorded as its host element, with a note on the step.
- Replay uses the recorded locator ladder, not Playwright's auto-waiting: it waits up to 6 seconds for an element, then fails that step and stops.
- Chrome allows about two visible-tab captures a second, so a very fast flow can lose a screenshot. The step says so.

## Permissions, in plain words

| Permission | Why |
|---|---|
| Site access (optional, you choose) | Page features only run on sites you allow in Settings. Nothing is granted at install. |
| activeTab, scripting | Popup and Alt+K actions work on the tab you are on, only when you click them. |
| tabs, tabGroups, sessions, history, bookmarks | Tab tools, palette search, recently closed, new-site check. |
| declarativeNetRequest, webNavigation | The site blocker, redirects, clean links. |
| storage, unlimitedStorage | Your data, in this browser only. |
| downloads, cookies, browsingData, contentSettings | Downloads panel and rename, cookie tools and login switcher, "clear this site", auto-deny notification prompts. |
| alarms, idle, notifications, tts, contextMenus, management, favicon | Timers, time tracking, alerts, read aloud, right-click menus, extension audit, site icons. |
| geolocation | Only used if you click "Use my location" for weather. PRISM never looks up your location on its own. |

## Your data

Everything is in `chrome.storage.local` in this browser. Settings > **Backup** exports it to a JSON file and imports it on another PC.

The export includes things like clipboard history and any saved login cookies (Login switcher). Treat the file like a password. Do not share it or commit it anywhere.

## PDF Studio

Open **PDF Studio** from the popup or Tools to use a dedicated full-page workspace with 16 local operations. Drag PDFs into the workspace, arrange their order, choose an operation and preview its result before downloading. The original files are not modified, and the document bytes remain in the page's memory. Merge handles multiple PDFs; other operations work on one PDF at a time. Splitting produces a separate download for each part. The command palette also links directly to common PDF operations.

| Pages | Finishing | Document |
|---|---|---|
| Merge, extract, split, remove, reorder, reverse, rotate, add a blank page | Watermark, page numbers, crop visible margins, fit content on A4/A5/Letter | Edit title/author/subject/keywords, flatten forms, attach files, optimize structure |

Fill & sign now previews the PDF in-page: draw, type or upload a visual signature; drag, resize and place it on the current, selected or all pages before export. It also supports text fields, checkboxes, dropdowns, option lists and radio groups. Rotated pages cannot yet receive visual signatures. Images to PDF supports manual page order, orientation, margins, paper size and image quality. PDF.js renders the document locally on the dedicated page; PDF and GIF libraries load only when their respective tools open, which keeps the rest of Tools faster.

**Limits:** Password-protected files, OCR, Office conversion, PDF-to-image rendering, secure redaction, certificate-based signatures and PDF/A validation need additional specialist engines and are not offered. Crop only changes the visible area; it is not redaction. Resizing copies visible page content and does not retain interactive elements on those pages. Page-copy operations may not preserve document-level bookmarks, attachments and interactive fields. PDF edits may invalidate existing digital signatures. Text watermarks and page numbers use a bundled Latin font and currently require pages with zero rotation. Structural optimization does not downsample images, so some files may grow. The workspace limits batches to 40 PDFs/150 MB, or 50 images/150 MB, to avoid browser memory exhaustion.

## Honest limits

- **Timers**: the task timer and Pomodoro tick every second on the new tab and in the popup. The toolbar badge shows whole minutes only, because Chrome lets the background wake about once every 30 seconds at most. A full 25-minute Pomodoro running into its break has not been tested yet.

- **Screen recorder format**: Chrome records MP4 (H.264) directly, so there is no conversion step and nothing is uploaded. On an older Chrome that cannot record MP4, you get a WebM file instead and the page tells you so. Checked in Chrome 151: an MP4 file is produced from a test stream. A real screen + mic recording has not been tried yet.

- **Tested so far**: automated checks in headless Chrome on a local test page. The extension loads; all 46 background features start with no errors; 74 page features load on a web page with no errors; 47 page actions run (2 are pickers that wait for your click, and translation needs Chrome's on-device model, which the test browser does not have); all 31 Tools sections open; new tab, popup and Settings open with no errors.
- **Not tested yet on real sites**: Gmail, LinkedIn, Naukri, Indeed, IRCTC, YouTube, Amazon, Flipkart, Myntra, X, Reddit, and the ChatGPT/Claude/Gemini auto-fill. These features read the site's page layout, and sites change their layout often. Expect some to need fixes.
- **Not tested yet at all**: on-device AI (Summarizer, Rewriter, Proofreader, Translator), screen recorder, replay buffer, webcam bubble, video to GIF, new standalone PDF Studio and visual signing in an unpacked browser (PDF engine checks use real generated PDF files), signing on real customer forms, image compression, downloads rename/sort rules, blocker schedules and alarms over real time, keyboard shortcuts, right-click menus, desktop notifications, the login switcher, and the price and page monitors over several hours.
- Price watch and page monitor only check while Chrome is open.
- The blocker is a speed bump, not a lock. Anyone can turn PRISM off in `chrome://extensions`.
- On-device AI needs a recent desktop Chrome and a supported computer. When it is missing PRISM falls back to the web chat.
- The Login switcher swaps cookie sets. It is not a true container like Firefox has; some sites also keep you logged in with other storage.
- IRCTC fill only types passenger details. It never solves captchas or presses Book.

## Common problems

- **"Nothing happens on a website."** Allow that site in Settings > Site access, then reload the page.
- **"Alt+K does nothing."** Another app may use it. Change it at `chrome://extensions/shortcuts`.
- **"Manifest file is missing or unreadable"** when loading: you picked the wrong folder. Choose the folder that has `manifest.json` directly inside.
- **"Summarize opens ChatGPT instead of working in place."** Your Chrome has no on-device model. That is the fallback working as designed.
- **Error badge on the extensions page**: click **Errors**, copy the text, and open an issue.
- **After updating the code**: go to `chrome://extensions` and press the reload arrow on PRISM.

## For developers

Plain JavaScript, HTML and CSS. No build step. See [AGENTS.md](AGENTS.md) for the layout and conventions.

## License

MIT, see [LICENSE](LICENSE). Bundled libraries and fonts: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

