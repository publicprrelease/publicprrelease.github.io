# The submission queue, as a Google Sheet

This is the Apps Script that puts each website submission into a row of the
private queue sheet, and keeps the public read-only sheet in step with the desk's
decision. The site build reads the public sheet, so nothing publishes until a row
is set to Approve.

## Set it up once

1. Open the queue sheet: https://docs.google.com/spreadsheets/d/1_CLW0Bck9JYADqNxwFpzH3pxMKbTz7oVs1Ta5JmKI0w/edit
2. Extensions, then Apps Script. Delete what is in the window.
3. Open `Code.gs` in this folder, copy all of it, paste it in.
4. Press Save. Pick `setup` in the dropdown and press Run. Google asks for
   permission: choose the account, then Advanced, then "Go to PR queue (unsafe)".
   That warning is normal for a script that is not in the add-on store.
5. Deploy, New deployment, the gear icon, Web app. Execute as "Me", Who has
   access "Anyone", then Deploy and copy the URL.
6. Paste that URL into cell A9 of the "How it works" tab. The site's intake
   service reads it from there.

"Anyone" means anyone can send a submission to the script. It cannot read the
sheet back: the only thing it can do is add a row, and the website's spam checks
run before anything reaches it.

## What it writes

- Private sheet, `Queue` tab: one row per submission, including the contact name
  and email. Nobody but the owner can open it.
- Public sheet, `Approved` tab: only rows set to Approve, and only the fields
  that are about to be published. No contact details.
