# TC-001 — Support desk · demo app

| | |
| --- | --- |
| Case ID | TC-001 |
| Priority | High |
| Type | Functional |
| Environment | http://127.0.0.1:8123/tests/fixtures/app.html |
| Browser | Chrome 159 on Linux · 1440×900 |
| Recorded | 26 Dec 2026, 10:00 |
| Steps | 9 |

## Objective

Complete the recorded flow on 127.0.0.1 and confirm each step behaves as described below.

## Preconditions

1. The app is open at the environment URL above.
2. Test data row 1 from `testdata.csv` is loaded (values in the table below).
3. The account or record the flow needs already exists.

## Test data

| Variable | Value | Sensitive | Used in |
| --- | --- | --- | --- |
| `emailAddress` | qa.tester@example.com | no | step 2 |
| `password` | •••••••••• (hidden) | yes | step 3 |
| `subject` | Printer jams on the third page | no | step 6 |
| `priority` | high | no | step 7 |
| `details` | Reproduced twice on the office printer, paper tray two. | no | step 8 |

## Steps

| # | Action | Test data | Expected result | Locator | Screenshot |
| --- | --- | --- | --- | --- | --- |
| 1 | Open /tests/fixtures/app.html | — | The page opens at /tests/fixtures/app.html | — | — |
| 2 | Enter the test data in textbox "Email address" | `emailAddress` = "qa.tester@example.com" | The field holds "qa.tester@example.com" | `getByTestId('signin-email')` | [step-02](screenshots/step-02.jpg) |
| 3 | Enter the test data in textbox "Password" | `password` = •••••••••• (hidden) | The field keeps the value entered | `locator('#password')` | [step-03](screenshots/step-03.jpg) |
| 4 | Click button "Sign in" | — | Heading "Open tickets" is displayed | `getByTestId('signin-submit')` | [step-04](screenshots/step-04.jpg) |
| 5 | Click button "New ticket" | — | A dialog opens: "New ticket" | `getByTestId('new-ticket')` | [step-05](screenshots/step-05.jpg) |
| 6 | Enter the test data in textbox "Subject" | `subject` = "Printer jams on the third page" | The field holds "Printer jams on the third page" | `getByLabel('Subject')` | [step-06](screenshots/step-06.jpg) |
| 7 | Select "High" in combobox "Priority" | `priority` = "High" | The option "High" is selected | `locator('#priority')` | [step-07](screenshots/step-07.jpg) |
| 8 | Enter the test data in textbox "Details" | `details` = "Reproduced twice on the office printer, paper tray two." | The field holds "Reproduced twice on the office printer, paper tray two." | `locator('#details')` | [step-08](screenshots/step-08.jpg) |
| 9 | Click button "Create ticket" | — | Message shown: "Ticket TKT-1042 created" | `locator('#create-ticket')` | [step-09](screenshots/step-09.jpg) |

## Locator detail

### Step 2 — Enter the test data in textbox "Email address"

| Strategy | Locator | Confidence |
| --- | --- | --- |
| test id | `page.getByTestId('signin-email')` | high |
| id | `page.locator('#email')` | high |
| label | `page.getByLabel('Email address')` | high |
| name attribute | `page.locator('input[name="email"]')` | high |
| css | `div.card > form > div.field:nth-of-type(1) > input` | any tool |
| xpath | `/html/body/main/section[1]/div/form/div[1]/input` | last resort |

### Step 3 — Enter the test data in textbox "Password"

| Strategy | Locator | Confidence |
| --- | --- | --- |
| id | `page.locator('#password')` | high |
| label | `page.getByLabel('Password')` | high |
| name attribute | `page.locator('input[name="password"]')` | high |
| role + name | `page.getByRole('textbox', { name: 'Password' })` | high |
| css | `div.field:nth-of-type(2) > input` | any tool |
| xpath | `/html/body/main/section[1]/div/form/div[2]/input` | last resort |

### Step 4 — Click button "Sign in"

| Strategy | Locator | Confidence |
| --- | --- | --- |
| test id | `page.getByTestId('signin-submit')` | high |
| role + name | `page.getByRole('button', { name: 'Sign in' })` | high |
| css path | `page.locator('div.row:nth-of-type(3) > button.btn.primary')` | low |
| css | `div.row:nth-of-type(3) > button.btn.primary` | any tool |
| xpath | `/html/body/main/section[1]/div/form/div[3]/button` | last resort |

### Step 5 — Click button "New ticket"

| Strategy | Locator | Confidence |
| --- | --- | --- |
| test id | `page.getByTestId('new-ticket')` | high |
| id | `page.locator('#new-ticket')` | high |
| role + name | `page.getByRole('button', { name: 'New ticket' })` | high |
| css path | `page.locator('div.row:nth-of-type(1) > button.btn.primary')` | low |
| css | `div.row:nth-of-type(1) > button.btn.primary` | any tool |
| xpath | `/html/body/main/section[2]/div[1]/button` | last resort |

### Step 6 — Enter the test data in textbox "Subject"

| Strategy | Locator | Confidence |
| --- | --- | --- |
| label | `page.getByLabel('Subject')` | high |
| name attribute | `page.locator('input[name="subject"]')` | high |
| role + name | `page.getByRole('textbox', { name: 'Subject' })` | high |
| css path | `page.locator('dialog > form > div.field:nth-of-type(1) > input')` | low |
| css | `dialog > form > div.field:nth-of-type(1) > input` | any tool |
| xpath | `/html/body/dialog/form/div[1]/input` | last resort |

### Step 7 — Select "High" in combobox "Priority"

| Strategy | Locator | Confidence |
| --- | --- | --- |
| id | `page.locator('#priority')` | high |
| label | `page.getByLabel('Priority')` | high |
| name attribute | `page.locator('select[name="priority"]')` | high |
| role + name | `page.getByRole('combobox', { name: 'Priority' })` | high |
| css | `select` | any tool |
| xpath | `/html/body/dialog/form/div[2]/select` | last resort |

### Step 8 — Enter the test data in textbox "Details"

| Strategy | Locator | Confidence |
| --- | --- | --- |
| id | `page.locator('#details')` | high |
| label | `page.getByLabel('Details')` | high |
| name attribute | `page.locator('textarea[name="details"]')` | high |
| role + name | `page.getByRole('textbox', { name: 'Details' })` | high |
| css | `textarea` | any tool |
| xpath | `/html/body/dialog/form/div[3]/textarea` | last resort |

### Step 9 — Click button "Create ticket"

| Strategy | Locator | Confidence |
| --- | --- | --- |
| id | `page.locator('#create-ticket')` | high |
| role + name | `page.getByRole('button', { name: 'Create ticket' })` | high |
| css path | `page.locator('div.pagerow.row:nth-of-type(4) > button.btn.primary:nth-of-type(1)')` | low |
| css | `div.pagerow.row:nth-of-type(4) > button.btn.primary:nth-of-type(1)` | any tool |
| xpath | `/html/body/dialog/form/div[4]/button[1]` | last resort |

## Risks and notes

- Step 6: The id "react-1x9f2k" looks generated, so it is skipped.
- Sensitive values are hidden in this document. PRISM keeps them locally so the case can replay; export with values only for a private copy.

## Replay

1. Open PRISM > Tools > **Test cases**, pick TC-001, and press **Replay in this tab**.
2. Or run the steps by hand with the values in `testdata.csv`.
3. Change a value in the dataset and replay again to check the same flow with different data.
